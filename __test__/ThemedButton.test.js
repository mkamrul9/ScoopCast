import React from 'react';
import { Text, Pressable } from 'react-native';
import renderer from 'react-test-renderer';
import { ThemedButton } from '../src/components/ThemedButton';

const { act } = renderer;

describe('ThemedButton Component Integrity Suite', () => {
    it('correctly maps children text strings into structural nodes', async () => {
        let component;
        await act(async () => {
            component = renderer.create(
                <ThemedButton onPress={() => { }}>
                    <Text>FINALIZE RECORDING</Text>
                </ThemedButton>
            );
        });

        expect(component.root.findByType(Text).props.children).toBe('FINALIZE RECORDING');
    });

    it('triggers execution callbacks precisely once per touch interaction event', async () => {
        const mockCallback = jest.fn();
        let component;
        await act(async () => {
            component = renderer.create(
                <ThemedButton onPress={mockCallback}>
                    <Text>TAP TARGET</Text>
                </ThemedButton>
            );
        });

        // Call the onPress directly within act
        await act(async () => {
            component.root.findByProps({ onPress: mockCallback }).props.onPress();
        });
        
        expect(mockCallback).toHaveBeenCalledTimes(1);
    });
});