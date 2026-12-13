import { AppRegistry } from 'react-native';
import { handleCallPresses } from './callPresses';

// Loaded from index.ts at start-up. A button pressed on a call-like alert starts CallActionService (native), which runs
// this task without opening the app. It handles every saved press.
export const CALL_ACTION_TASK = 'ParnCallAction';

AppRegistry.registerHeadlessTask(CALL_ACTION_TASK, () => async () => {
  await handleCallPresses();
});
