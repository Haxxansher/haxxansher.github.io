# Question assistant

A small service that answers visitors' general questions from the website's own text, in English and Urdu. The website is on GitHub Pages, which cannot keep a key private, so this part runs on Netlify.

**Turn it on**

1. In Netlify, import this repository as a new project with the base directory `assistant`.
2. Netlify AI Gateway supplies OpenAI access on credit-based plans and uses that plan's credits. To use your own OpenAI account, add `OPENAI_API_KEY` to the project.
3. Put `https://NAME.netlify.app/api/ask` in `ASSISTANT` at the end of `assets/site.js`.

**Turn it off:** make `ASSISTANT` empty again.

**After changing page text:** `python3 assistant/tools/build_knowledge.py`, so that answers match the site.

`OPENAI_MODEL` picks another model. Each visitor can ask 10 questions a minute. Tests: `npm ci && npm test`.
