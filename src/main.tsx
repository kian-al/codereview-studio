import {createRoot} from 'react-dom/client';
import { isTauriRuntime } from './services/rpcClient';
import NativeVerification from './NativeVerification';
import './index.css';

const root = createRoot(document.getElementById('root')!);
if (isTauriRuntime()) {
  root.render(<NativeVerification />);
} else {
  void import('./App.tsx').then(({ default: App }) => root.render(<App />));
}
