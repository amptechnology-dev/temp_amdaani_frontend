import React, {useState} from 'react';
import {Keyboard} from 'react-native';
import {IconButton} from 'react-native-paper';
import HsnCodeSelectorBottomSheet from './HsnCodeSelectorBottomSheet';

export default function ItemHsnPicker({onSelect}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <IconButton
        icon="magnify"
        accessibilityLabel="Search and edit HSN codes"
        style={{alignSelf: 'center', margin: 0}}
        onPress={() => {
          Keyboard.dismiss();
          setOpen(true);
        }}
      />
      {open && (
        <HsnCodeSelectorBottomSheet
          onDismissPicker={() => setOpen(false)}
          onHsnCodeSelect={row => {
            onSelect(row);
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
