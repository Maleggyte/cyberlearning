import type {
  BrowserPageData, ScenarioCondition, ScenarioConfig, ScenarioEffect, ScenarioEvent, ScenarioOutcome, ScenarioValue, ScoringRule,
} from './scenario';
import { getPointsEvaluation, tracksScenarioActions } from './scenario';
import { indexScenarioPages, parseScenarioUrl } from './scenarioUrl';
import { scenarioButtonGroups } from './scenarioButtons';
import { indexScenarioRisks } from './scenarioRisk';

export interface ScenarioStep {
  effects: ScenarioEffect[];
  awarded_rules: string[];
  score_delta: number;
  feedback?: { type: ScoringRule['type']; label: string; message?: string };
  ignored: boolean;
}

const URL_EVENTS = new Set<ScenarioEvent['event']>([
  'url_visited', 'browser_link_clicked', 'browser_popup_opened', 'email_link_clicked', 'chat_link_clicked',
  'website_reported', 'warning_back', 'warning_ignored',
]);

function eventTarget(event: ScenarioEvent['event'], target?: string) {
  return target && URL_EVENTS.has(event) ? parseScenarioUrl(target)?.href ?? target : target;
}

function indexByEvent<T extends { event?: ScenarioEvent['event']; target?: string }>(items: T[]) {
  const index = new Map<ScenarioEvent['event'], T[]>();
  for (const item of items) {
    if (!item.event) continue;
    const target = eventTarget(item.event, item.target);
    const indexed = target === item.target ? item : { ...item, target };
    const existing = index.get(item.event);
    if (existing) existing.push(indexed);
    else index.set(item.event, [indexed]);
  }
  return index;
}

type EventCounter = { count: number; limit: number };

export class ScenarioRun {
  readonly flags = new Map<string, ScenarioValue>();
  score = 0;
  outcome: ScenarioOutcome | null = null;
  readonly history: { event: ScenarioEvent['event']; target?: string; awardedRules: string[]; scoreDelta: number }[] = [];

  private readonly eventCounts = new Map<ScenarioEvent['event'], Map<string | undefined, EventCounter>>();
  private readonly awardCounts = new Map<string, number>();
  private readonly firedTriggers = new Set<string>();
  private readonly rulesById: Map<string, ScoringRule>;
  private readonly evaluation: ReturnType<typeof getPointsEvaluation>;
  private readonly requiredSteps;
  private readonly completedStepIds = new Set<string>();
  private readonly rulesByEvent;
  private readonly triggersByEvent;
  private readonly pagesByUrl: Map<string, BrowserPageData>;
  private readonly buttonIds = new Set<string>();
  private readonly risks: ReturnType<typeof indexScenarioRisks>;

  constructor(private readonly config: ScenarioConfig) {
    this.evaluation = getPointsEvaluation(config);
    this.requiredSteps = config.evaluation?.mode === 'non_scoring' ? config.evaluation.required_steps : [];
    const rules = this.evaluation?.rules ?? [];
    this.rulesById = new Map(rules.map(rule => [rule.id, rule]));
    this.rulesByEvent = indexByEvent(rules);
    this.triggersByEvent = indexByEvent(config.triggers);
    this.pagesByUrl = indexScenarioPages(config.apps_data.browser.pages);
    this.risks = indexScenarioRisks(config);
    for (const [buttons] of scenarioButtonGroups(config)) for (const button of buttons) this.buttonIds.add(button.id);
    for (const entry of [...config.triggers, ...rules]) {
      for (const condition of entry.when ?? []) {
        if (condition.type !== 'event_seen') continue;
        let counters = this.eventCounts.get(condition.event);
        if (!counters) {
          counters = new Map();
          this.eventCounts.set(condition.event, counters);
        }
        const target = eventTarget(condition.event, condition.target);
        const limit = Math.max(counters.get(target)?.limit ?? 0, condition.min_count ?? 1);
        counters.set(target, { count: 0, limit });
      }
    }
  }

  get lab() { return this.config.metadata.lab; }
  get evaluationMode() { return this.config.evaluation?.mode ?? 'scoring'; }
  get tracksActions() { return tracksScenarioActions(this.config); }
  get completedSteps() { return [...this.completedStepIds]; }
  get canFinish() { return this.completedStepIds.size === this.requiredSteps.length; }

  trackedTarget(event: ScenarioEvent): string | undefined {
    const target = eventTarget(event.event, event.target);
    if (!target || target.length > 240) return undefined;
    if (event.event === 'button_clicked') return this.buttonIds.has(target) ? target : undefined;
    if (event.event === 'risk_reported') return this.risks.categories.has(target) ? target : undefined;
    if (this.risks.reports.get(event.event)?.has(target)) return target;
    const entries = [...(this.rulesByEvent.get(event.event) ?? []), ...(this.triggersByEvent.get(event.event) ?? [])];
    if (entries.some(entry => entry.target === target)) return target;
    if (this.requiredSteps.some(step => step.event === event.event && eventTarget(step.event, step.target) === target)) return target;
    return this.eventCounts.get(event.event)?.has(target) ? target : undefined;
  }

  private matches(conditions?: ScenarioCondition[]) {
    return conditions?.every(condition => {
      switch (condition.type) {
        case 'event_seen':
          return (this.eventCounts.get(condition.event)?.get(eventTarget(condition.event, condition.target))?.count ?? 0) >= (condition.min_count ?? 1);
        case 'flag':
          return this.flags.get(condition.key) === condition.equals;
        case 'score_at_least':
          return this.score >= condition.points;
        case 'score_at_most':
          return this.score <= condition.points;
      }
    }) ?? true;
  }

  private countEvent(event: ScenarioEvent) {
    const counters = this.eventCounts.get(event.event);
    if (!counters) return;
    const all = counters.get(undefined);
    if (all && all.count < all.limit) all.count += 1;
    if (event.target !== undefined) {
      const exact = counters.get(event.target);
      if (exact && exact.count < exact.limit) exact.count += 1;
    }
  }

  dispatch(event: ScenarioEvent): ScenarioStep {
    const target = eventTarget(event.event, event.target);
    const unknownButton = event.event === 'button_clicked' && (target === undefined || !this.buttonIds.has(target));
    const unknownRisk = event.event === 'risk_reported' && (!target || !this.risks.categories.has(target));
    const step: ScenarioStep = {
      effects: [], awarded_rules: [], score_delta: 0,
      ignored: this.outcome !== null || unknownButton || unknownRisk || (event.event === 'scenario_finished' && !this.canFinish),
    };
    if (step.ignored) return step;
    const events: ScenarioEvent[] = [{ event: event.event, target }];
    const riskId = target ? this.risks.reports.get(event.event)?.get(target) : undefined;
    if (riskId) events.push({ event: 'risk_reported', target: riskId });
    const matchesEvent = (entry: Partial<ScenarioEvent>) => events.some(current =>
      entry.event === current.event && (!entry.target || eventTarget(current.event, entry.target) === current.target));
    for (const required of this.requiredSteps) {
      if (!this.completedStepIds.has(required.id) && matchesEvent(required)) {
        this.completedStepIds.add(required.id);
        step.feedback ??= { type: 'positive', label: required.label };
      }
    }
    const previousScore = this.score;

    const feedback = (rule: ScoringRule) => ({
      type: rule.type, label: rule.label, ...(rule.feedback_message && { message: rule.feedback_message }),
    });
    const award = (rule: ScoringRule) => {
      const count = this.awardCounts.get(rule.id) ?? 0;
      if (count >= (rule.max_awards ?? 1) || step.awarded_rules.includes(rule.id)) return;
      this.awardCounts.set(rule.id, count + 1);
      const points = this.config.evaluation ? rule.type === 'positive' ? Math.max(0, rule.points) : 0 : rule.points;
      this.score = Math.max(0, Math.min(this.evaluation?.maximum ?? 0, this.score + points));
      step.awarded_rules.push(rule.id);
      if (!step.feedback || (rule.type === 'penalty' && step.feedback.type !== 'penalty')) {
        step.feedback = feedback(rule);
      }
    };

    for (const rule of events.flatMap(item => this.rulesByEvent.get(item.event) ?? [])) {
      if (!matchesEvent(rule) || !this.matches(rule.when)) continue;
      award(rule);
      if (rule.type === 'penalty' && step.feedback?.type !== 'penalty') {
        step.feedback = feedback(rule);
      }
    }

    for (const trigger of events.flatMap(item => this.triggersByEvent.get(item.event) ?? [])) {
      if (!matchesEvent(trigger) ||
        this.firedTriggers.has(trigger.id) || !this.matches(trigger.when)) continue;
      if (!this.canFinish && trigger.actions.some(action => action.type === 'finish')) continue;
      if (trigger.once) this.firedTriggers.add(trigger.id);

      for (const action of trigger.actions) {
        switch (action.type) {
          case 'show_feedback':
            if (action.kind === 'incident' || step.feedback?.type !== 'penalty') {
              step.feedback = {
                type: action.kind === 'incident' ? 'penalty' : 'positive',
                label: action.title,
                ...(action.message && { message: action.message }),
              };
            }
            break;
          case 'show_notification':
            if (action.presentation === 'incident') {
              step.feedback = { type: 'penalty', label: action.title, message: action.body };
            } else {
              step.effects.push(action);
            }
            break;
          case 'set_flag':
            this.flags.set(action.key, action.value);
            break;
          case 'award_rule': {
            const rule = this.rulesById.get(action.rule_id);
            if (rule && this.matches(rule.when)) award(rule);
            break;
          }
          case 'finish':
            this.outcome = { status: action.status, title: action.title, message: action.message };
            break;
          default:
            step.effects.push(action);
        }
        if (this.outcome) break;
      }
      if (this.outcome) break;
    }

    if (event.event === 'url_visited' && target &&
      this.pagesByUrl.get(target)?.is_suspicious && step.feedback?.type !== 'penalty') {
      step.feedback = { type: 'penalty', label: 'Membuka Situs Mencurigakan' };
    }
    if (this.outcome?.status === 'failed' && step.feedback?.type !== 'penalty') {
      step.feedback = { type: 'penalty', label: this.outcome.title };
    }
    step.score_delta = this.score - previousScore;
    for (const action of events) this.countEvent(action);
    if (this.lab || this.config.evaluation?.mode === 'non_scoring') {
      if (event.event === 'scenario_finished' && !this.outcome) {
        if (this.evaluation) {
          const passed = this.score >= this.evaluation.threshold;
          this.outcome = { status: passed ? 'passed' : 'failed', title: passed ? 'LAB berhasil' : 'LAB belum lulus' };
        } else {
          this.outcome = { status: 'completed', title: 'Latihan selesai' };
        }
      }
      if (this.lab) {
        const safeTarget = this.trackedTarget({ event: event.event, target });
        this.history.push({ event: event.event, target: safeTarget, awardedRules: step.awarded_rules, scoreDelta: step.score_delta });
        if (this.history.length > 200) this.history.shift();
      }
    }
    return step;
  }
}
