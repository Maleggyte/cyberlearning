import {
	env,
	createExecutionContext,
	waitOnExecutionContext,
	SELF,
} from "cloudflare:test";
import { describe, it, expect } from "vitest";
import worker from "../src/index";

// For now, you'll need to do something like this to get a correctly-typed
// `Request` to pass to `worker.fetch()`.
const IncomingRequest = Request<unknown, IncomingRequestCfProperties>;

const apiMessage = { success: true, message: "Windows OS Simulator API is running" };

describe("Windows OS Simulator worker", () => {
	it("serves the API entry point", async () => {
		const request = new IncomingRequest("http://example.com");
		// Create an empty context to pass to `worker.fetch()`.
		const ctx = createExecutionContext();
		const response = await worker.fetch(request, env, ctx);
		// Wait for all `Promise`s passed to `ctx.waitUntil()` to settle before running test assertions
		await waitOnExecutionContext(ctx);
		expect(await response.json()).toEqual(apiMessage);
	});

	it("serves the same API entry point through the worker binding", async () => {
		const response = await SELF.fetch("https://example.com");
		expect(await response.json()).toEqual(apiMessage);
	});
});
