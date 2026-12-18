import '@fontsource-variable/inter';
import '@fontsource-variable/plus-jakarta-sans';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import App from './App';
import { ChatProvider } from './chat';
import './index.css';
import { LibraryProvider } from './library';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <LibraryProvider>
        <ChatProvider>
          <App />
        </ChatProvider>
      </LibraryProvider>
    </BrowserRouter>
  </StrictMode>,
);
