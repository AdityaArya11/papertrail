import { Analytics, type BeforeSendEvent } from '@vercel/analytics/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ThemeProvider } from '@/components/theme-provider';
import { App } from './App';
import './index.css';

function sanitizeAnalyticsUrl(event: BeforeSendEvent) {
  const url = new URL(event.url, window.location.origin);
  if (/^\/orders\/[^/]+\/?$/.test(url.pathname)) {
    url.pathname = '/orders/:id';
  } else if (url.pathname !== '/' && url.pathname !== '/tracking') {
    return null;
  }
  return { ...event, url: url.origin + url.pathname };
}

const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error('Root element #root was not found');
}

createRoot(rootElement).render(
  <StrictMode>
    <BrowserRouter>
      <ThemeProvider>
        <App />
      </ThemeProvider>
      {import.meta.env.PROD && <Analytics beforeSend={sanitizeAnalyticsUrl} />}
    </BrowserRouter>
  </StrictMode>,
);
