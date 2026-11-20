import React, { forwardRef } from 'react';
import { TextInput } from 'react-native-paper';
import { BottomSheetTextInput } from '@gorhom/bottom-sheet';

// Keep Paper's labels and styling while registering focus with the sheet.
const SheetTextInput = forwardRef((props, ref) => (
  <TextInput
    {...props}
    ref={ref}
    render={inputProps => <BottomSheetTextInput {...inputProps} />}
  />
));

SheetTextInput.Icon = TextInput.Icon;
SheetTextInput.Affix = TextInput.Affix;
SheetTextInput.displayName = 'SheetTextInput';
export default SheetTextInput;
