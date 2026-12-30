import React from 'react';
import renderer, { act } from 'react-test-renderer';
import { Switch, TextInput } from 'react-native';
import { useSessionStore } from '../src/store/useSessionStore';
import { useSettingsStore } from '../src/store/useSettingsStore';
import { FlagEditor } from '../src/components/FlagEditor';
import Library from '../app/(tabs)/library';
import Settings from '../app/(tabs)/settings';
import Session from '../app/session/[id]';
import Paywall from '../app/paywall';

const mockRouter = { push: jest.fn(), back: jest.fn(), replace: jest.fn() };
const mockParams = { id: 's1' };
const mockPlayer = {
    seekTo: jest.fn(async () => {}), play: jest.fn(), pause: jest.fn(), setPlaybackRate: jest.fn(),
};
const mockStatus = { currentTime: 0, playing: false, isLoaded: true };

jest.mock('expo-router', () => ({
    useRouter: () => mockRouter,
    useLocalSearchParams: () => mockParams,
    useFocusEffect: (effect) => require('react').useEffect(effect, [effect]),
    Redirect: ({ href }) => `redirect:${href}`,
}));
jest.mock('expo-audio', () => ({
    RecordingPresets: { HIGH_QUALITY: {} },
    setAudioModeAsync: jest.fn(async () => {}),
    useAudioPlayer: () => mockPlayer,
    useAudioPlayerStatus: () => mockStatus,
}));
jest.mock('expo-file-system', () => require('./helpers/diskFileSystem'));

const flag = { id: 'f1', type: 'quote', time: 14000, start: 4000, end: 16000, note: '' };
const session = {
    id: 's1', name: 'Mayor interview', date: '2026-12-30T10:00:00.000Z', duration: 25000,
    fileName: 'scoopcast_s1.m4a', peaks: [0.2, 0.8], markers: [flag],
};

let root;
const render = async (element) => {
    await act(async () => { root = renderer.create(element); });
    return root;
};
const text = () => {
    const walk = (node) => (typeof node === 'string' ? node : (node?.children ?? []).map(walk).join(''));
    return [root.toJSON()].flat().map(walk).join('|');
};
const byLabel = (label) =>
    root.root.findAll((n) => n.props.accessibilityLabel === label && n.props.onPress)[0];

beforeEach(async () => {
    jest.clearAllMocks();
    require('expo-file-system').reset();
    useSessionStore.setState({ sessions: [session] });
});
afterEach(async () => { await act(async () => { root.unmount(); }); });
afterAll(() => require('expo-file-system').cleanUp());

test('library lists recordings, and says so when empty', async () => {
    await render(<Library />);
    expect(text()).toContain('Mayor interview');
    await act(async () => { useSessionStore.setState({ sessions: [] }); });
    expect(text()).not.toContain('Mayor interview');
});

test('player shows the reel and its moments', async () => {
    await render(<Session />);
    expect(text()).toContain('Highlight reel');
    expect(text()).toContain('0:12 of 0:25');
    expect(byLabel('Share clip: Quote')).toBeTruthy();
});

test('player says so when the audio is missing instead of pretending to play', async () => {
    const alert = jest.spyOn(require('react-native').Alert, 'alert').mockImplementation(() => {});
    await render(<Session />);
    await act(async () => { byLabel('Play').props.onPress(); });
    expect(alert.mock.calls[0][0]).toBe('Audio file missing');
    expect(mockPlayer.play).not.toHaveBeenCalled();
});

test('a deleted recording does not crash the player', async () => {
    useSessionStore.setState({ sessions: [] });
    await render(<Session />);
    expect(text()).toContain('no longer here');
});

test('a half-typed note is kept when the screen closes', async () => {
    const onChange = jest.fn();
    await render(<FlagEditor flag={flag} duration={25000} selected onChange={onChange} />);
    await act(async () => { root.root.findByType(TextInput).props.onChangeText('budget cut '); });
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => { root.update(<FlagEditor flag={flag} duration={25000} onChange={onChange} />); });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith({ note: 'budget cut' });
});

test('settings are stored', async () => {
    await render(<Settings />);
    await act(async () => { byLabel('30 seconds').props.onPress(); });
    const [quality] = root.root.findAllByType(Switch);
    await act(async () => { quality.props.onValueChange(false); });
    expect(useSettingsStore.getState()).toMatchObject({ lookBackSeconds: 30, highQuality: false });
    expect(text()).toContain('About 29 MB per hour');
});

test('nothing for sale is shown while purchases are off', async () => {
    await render(<Settings />);
    expect(text()).not.toMatch(/upgrade|pro\b/i);
    await act(async () => { root.unmount(); });
    await render(<Paywall />);
    expect(text()).not.toMatch(/\$|month|year|trial/i);
});
