import { mount } from 'svelte';
import { loadPrefs } from './lib/prefs';
import './fonts.css';
import './app.css';

// The player's settings come from the server first; the app's stores read them as they load.
await loadPrefs();
const { default: App } = await import('./App.svelte');

export default mount(App, { target: document.getElementById('app')! });
