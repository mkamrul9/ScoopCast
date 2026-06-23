import { StyleSheet } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import RecordingConsole from './app/index';

export default function App() {
  return (
    <GestureHandlerRootView style={styles.container}>
      <RecordingConsole />
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
