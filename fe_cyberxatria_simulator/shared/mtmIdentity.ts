export const MTM_TEST_DOMAIN = 'mtm.test';
export const MTM_PORTAL_URL = `https://portal.${MTM_TEST_DOMAIN}`;

export const MTM_DEMO_USER = {
  name: 'Peserta MTM',
  email: `peserta@${MTM_TEST_DOMAIN}`,
  username: 'peserta.mtm',
} as const;

export const MTM_DEMO_CWD = `C:\\Users\\${MTM_DEMO_USER.username}>`;
