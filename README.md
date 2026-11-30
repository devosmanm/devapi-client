# DevAPI Studio: client

React + Vite + Tailwind front end. It talks to the DevAPI Studio server (repo `devapi-server`) through `/api/...` on its own address.

```
npm install
npm run dev      # http://localhost:5173, forwards /api to http://localhost:3001 (set API_URL to change)
npm test
npm run build    # output in dist/
```

In production, serve `dist/` and send `/api/*` to the server, and every other path to `index.html` (the app has its own routes).
