import './src/reminders/task';
import './src/reminders/callTask';
import './src/widget/task';
import { startLinkInbox } from './src/widget/linkInbox';
import { registerRootComponent } from 'expo';

import App from './App';

startLinkInbox(); // widget taps are received from the first moment, before any screen
registerRootComponent(App);
