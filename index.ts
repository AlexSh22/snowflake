import { registerRootComponent } from 'expo';
// Defines the background task before anything renders: Android can start the app only to run it.
import './src/recorder';
import App from './App';

registerRootComponent(App);
