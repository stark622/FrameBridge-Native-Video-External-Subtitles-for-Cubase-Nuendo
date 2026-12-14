import { serveWithSource } from './_shared/landing-source.js';

export function onRequestGet(context) {
  return serveWithSource(context, 'fb', context.env.DB);
}
