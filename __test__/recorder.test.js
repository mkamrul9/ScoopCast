import React from 'react';
import renderer, { act } from 'react-test-renderer';
import * as Audio from 'expo-audio';
import { useAudioRecorder } from '../src/hooks/useAudioRecorder';
import { useRecorderStore } from '../src/store/useRecorderStore';

jest.mock('expo-audio', () => {
    const native = {
        uri: 'file:///cache/recording-1.m4a',
        prepareToRecordAsync: jest.fn(async () => {}),
        record: jest.fn(),
        pause: jest.fn(),
        stop: jest.fn(async () => {}),
        getStatus: jest.fn(() => ({ isRecording: true, durationMillis: 5000, metering: -30 })),
    };
    return {
        native,
        listener: { current: null },
        RecordingPresets: { HIGH_QUALITY: { extension: '.m4a' } },
        requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
        setAudioModeAsync: jest.fn(async () => {}),
        useAudioRecorder(_options, onStatus) {
            require('expo-audio').listener.current = onStatus;
            return native;
        },
    };
});

const { native, listener } = Audio;
let hook;
let root;
const onFinished = jest.fn();
const Host = () => { hook = useAudioRecorder(onFinished); return null; };

beforeEach(async () => {
    jest.clearAllMocks();
    jest.useFakeTimers();
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await act(async () => { root = renderer.create(<Host />); });
});
afterEach(async () => {
    await act(async () => { root.unmount(); });
    jest.useRealTimers();
});

const start = () => act(async () => { await hook.start(); });
const tick = (ms) => act(async () => { jest.advanceTimersByTime(ms); });

test('records and delivers the result once', async () => {
    await start();
    expect(hook.phase).toBe('recording');
    expect(useRecorderStore.getState().isBusy).toBe(true);
    await tick(300);
    expect(hook.durationMillis).toBe(5000);

    // Both platforms also announce our own stop as a status event.
    native.stop.mockImplementationOnce(async () => {
        listener.current({ isFinished: true, url: native.uri });
    });
    await act(async () => { await hook.stop(); });

    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(onFinished).toHaveBeenCalledWith({ uri: native.uri, duration: 5000, peaks: [0.5, 0.5, 0.5] });
    expect(hook.phase).toBe('idle');
    expect(useRecorderStore.getState().isBusy).toBe(false);
});

test('stopping from the Android notification still saves the recording', async () => {
    await start();
    await tick(100);
    await act(async () => { listener.current({ isFinished: true, url: 'file:///cache/n.m4a' }); });
    expect(onFinished).toHaveBeenCalledTimes(1);
    expect(onFinished.mock.calls[0][0].uri).toBe('file:///cache/n.m4a');
    expect(hook.phase).toBe('idle');
    // A late tap on our own button must not save it again.
    await act(async () => { await hook.stop(); });
    expect(onFinished).toHaveBeenCalledTimes(1);
});

test('keeps recording in the background on both platforms', async () => {
    await start();
    expect(Audio.setAudioModeAsync).toHaveBeenCalledWith(expect.objectContaining({
        allowsBackgroundRecording: true, shouldPlayInBackground: true,
    }));
});

test('pause and resume continue the same recording', async () => {
    await start();
    await act(async () => { hook.pause(); });
    expect(hook.phase).toBe('paused');
    await act(async () => { hook.resume(); });
    expect(hook.phase).toBe('recording');
    expect(native.prepareToRecordAsync).toHaveBeenCalledTimes(1);
});

test('a refused microphone is reported and can be retried', async () => {
    Audio.requestRecordingPermissionsAsync.mockResolvedValueOnce({ granted: false });
    let result;
    await act(async () => { result = await hook.start(); });
    expect(result).toEqual({ started: false, permissionDenied: true });
    expect(hook.phase).toBe('idle');
    await start();
    expect(hook.phase).toBe('recording');
});

test('a failed start or stop never leaves the button stuck', async () => {
    native.prepareToRecordAsync.mockRejectedValueOnce(new Error('mic in use'));
    await start();
    expect(hook.phase).toBe('idle');

    await start();
    native.stop.mockRejectedValueOnce(new Error('stopped too early'));
    await act(async () => { await hook.stop(); });
    expect(hook.phase).toBe('idle');
    expect(onFinished).not.toHaveBeenCalled();
    await start();
    expect(hook.phase).toBe('recording');
});
