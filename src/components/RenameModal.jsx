import React, { useEffect, useState } from 'react';
import {
    KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View,
} from 'react-native';
import { THEME } from '../constants/theme';

export const RenameModal = ({ visible, currentName, onSave, onCancel }) => {
    const [name, setName] = useState(currentName ?? '');

    useEffect(() => {
        if (visible) setName(currentName ?? '');
    }, [visible, currentName]);

    const save = () => onSave(name.trim() || currentName);

    return (
        <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
            <KeyboardAvoidingView
                style={styles.overlay}
                behavior={Platform.OS === 'ios' ? 'padding' : undefined}
            >
                <View style={styles.sheet}>
                    <Text style={styles.title}>Rename recording</Text>
                    <TextInput
                        style={styles.input}
                        value={name}
                        onChangeText={setName}
                        onSubmitEditing={save}
                        placeholder="Name"
                        placeholderTextColor={THEME.subText}
                        accessibilityLabel="Recording name"
                        autoFocus
                        selectTextOnFocus
                        maxLength={80}
                    />
                    <View style={styles.actions}>
                        <Pressable style={styles.cancel} onPress={onCancel} accessibilityRole="button">
                            <Text style={styles.cancelText}>Cancel</Text>
                        </Pressable>
                        <Pressable style={styles.save} onPress={save} accessibilityRole="button">
                            <Text style={styles.saveText}>Save</Text>
                        </Pressable>
                    </View>
                </View>
            </KeyboardAvoidingView>
        </Modal>
    );
};

const styles = StyleSheet.create({
    overlay: {
        flex: 1, backgroundColor: 'rgba(0,0,0,0.8)', justifyContent: 'center', padding: 30,
    },
    sheet: {
        backgroundColor: THEME.surface, borderRadius: 24, padding: 24,
        borderWidth: 1, borderColor: THEME.border,
    },
    title: { fontSize: 18, fontWeight: '800', color: THEME.text, marginBottom: 16 },
    input: {
        backgroundColor: THEME.bg, color: THEME.text, fontSize: 16, padding: 14,
        borderRadius: 14, borderWidth: 1, borderColor: THEME.border, marginBottom: 20,
    },
    actions: { flexDirection: 'row', gap: 12 },
    cancel: {
        flex: 1, padding: 14, borderRadius: 14, backgroundColor: THEME.bg,
        alignItems: 'center', borderWidth: 1, borderColor: THEME.border,
    },
    cancelText: { color: THEME.subText, fontWeight: '700' },
    save: {
        flex: 1, padding: 14, borderRadius: 14, backgroundColor: THEME.primary, alignItems: 'center',
    },
    saveText: { color: '#FFF', fontWeight: '800' },
});
