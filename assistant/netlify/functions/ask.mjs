import OpenAI from 'openai';
import { answer } from '../../lib/answer.mjs';

// OPENAI_API_KEY and OPENAI_BASE_URL come from Netlify AI Gateway. Setting your own OPENAI_API_KEY overrides it.
export default req => answer(req,
  params => new OpenAI({ timeout: 40000, maxRetries: 0 }).responses.create(params),
  Netlify.env.get('OPENAI_MODEL') || 'gpt-6-luna');

export const config = {
  path: '/api/ask',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
