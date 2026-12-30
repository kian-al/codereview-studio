import {createRoot} from 'react-dom/client';
import { isTauriRuntime } from './services/rpcClient';
import NativeProjectsView from './features/projects/NativeProjectsView';
import './index.css';

const root = createRoot(document.getElementById('root')!);
if (isTauriRuntime()) {
  root.render(<NativeProjectsView />);
} else {
  void import('./App.tsx').then(({ default: App }) => root.render(<App />));
}
