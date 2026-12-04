/** Self-hosted installations can override the public site origin with APP_URL. */
export const siteUrl = new URL(process.env.APP_URL || 'https://www.context.webannotates.com');
