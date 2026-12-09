# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
]);
```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x';
import reactDom from 'eslint-plugin-react-dom';

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
]);
```

## AI-powered portfolio

Open **Explore with AI** to ask career questions, compare a job description with documented experience, or search the portfolio. Citations lead to the relevant portfolio sections.

Use Node.js 24 and run `npm ci` to install dependencies. `npm run dev` serves the frontend and local AI API. Copy the placeholder keys from `.env.example` into an ignored `.env.local` and configure Gemini and Upstash to use the AI tools. Use `npx vercel dev` when testing Vercel’s function runtime locally.

Run `npm run lint`, `npm test`, `npm run build` and `npm run test:e2e` to verify the project. Browser tests use Chrome and a Vite preview server. See the architecture documentation for deployment settings, safeguards and operating limits. [AI architecture](docs/AI_ARCHITECTURE.md)

## Private visitor analytics

Open `/admin/analytics` and sign in to **Portfolio Intelligence**. Overview shows traffic and
engagement metrics. Visitors opens on anonymous sessions, with raw events and CSV export available
in Individual Events. Use Campaigns to save shareable recruitment links and AI Insights to generate
an on-demand report. Use Settings to exclude the current browser after signing out.

Run `npm run analytics:credentials` in a private terminal to generate a password, password hash and session secret.
Store the password in a password manager. Set `ANALYTICS_ADMIN_PASSWORD_HASH` and `ANALYTICS_SESSION_SECRET`
as production secrets in Vercel, then redeploy. Analytics reuses the existing Upstash variables and is
enabled by default in production. Set `ANALYTICS_ENABLED=false` to pause collection. Retention defaults
to 90 days. The footer’s **Privacy** button opens the disclosure and analytics preference controls.
Existing `/privacy` links redirect to the portfolio and open the same dialog.

See the workspace guide for navigation, metric definitions, campaign attribution, AI thresholds
and troubleshooting. [Portfolio Intelligence](docs/PORTFOLIO_INTELLIGENCE.md)

See the collection and storage documentation for local tests, privacy, limits and rollback.
[Analytics architecture](docs/ANALYTICS_ARCHITECTURE.md)

## System Health

In Portfolio Intelligence, open **System Health** under **System** to inspect observed API and
dependency performance, request traces, errors, incidents, deployment history and resource usage.
The public `/api/health` route provides a minimal liveness check. Independent availability checks
and Telegram alerts require the optional runner configuration.
[Observability architecture](docs/OBSERVABILITY_ARCHITECTURE.md)
