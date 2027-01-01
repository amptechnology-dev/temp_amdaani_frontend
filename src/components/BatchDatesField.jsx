import DateTimePickerModal from 'react-native-modal-datetime-picker';
import MaterialCommunityIcons from 'react-native-vector-icons/MaterialCommunityIcons';
import React from 'react';
import {Keyboard, TouchableOpacity, View} from 'react-native';
import {Text, useTheme} from 'react-native-paper';

const BatchDatesField = ({ item, onChange }) => {
  const theme = useTheme();
  const [picker, setPicker] = React.useState(null);
  const val = f => String(item?.[f] || '').slice(0, 10);
  const show = d => (d ? d.split('-').reverse().join('-') : 'DD-MM-YYYY');
  const pad = n => String(n).padStart(2, '0');

  return (
    <View>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        {['mfgDate', 'expiryDate'].map(f => (
          <View
            key={f}
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              borderWidth: 1,
              borderColor: theme.colors.outline,
              borderRadius: 10,
            }}
          >
            <TouchableOpacity
              style={{ flex: 1, paddingLeft: 10, paddingVertical: 8 }}
              onPress={() => {
                Keyboard.dismiss();
                setPicker(f);
              }}
            >
              <Text style={{ fontSize: 11, color: theme.colors.onSurfaceVariant }}>
                {f === 'mfgDate' ? 'MFG Date' : 'Expiry Date'}
              </Text>
              <Text
                style={{
                  color: val(f) ? theme.colors.onSurface : theme.colors.onSurfaceVariant,
                }}
              >
                {show(val(f))}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={{ padding: 8 }}
              onPress={() => {
                if (val(f)) onChange({ [f]: null });
                else {
                  Keyboard.dismiss();
                  setPicker(f);
                }
              }}
            >
              <MaterialCommunityIcons
                name={val(f) ? 'close' : 'calendar-blank-outline'}
                size={18}
                color={theme.colors.onSurfaceVariant}
              />
            </TouchableOpacity>
          </View>
        ))}
      </View>
      <DateTimePickerModal
        isVisible={!!picker}
        mode="date"
        date={val(picker) ? new Date(`${val(picker)}T12:00:00`) : new Date()}
        minimumDate={
          picker === 'expiryDate' && val('mfgDate')
            ? new Date(`${val('mfgDate')}T00:00:00`)
            : undefined
        }
        maximumDate={
          picker === 'mfgDate' && val('expiryDate')
            ? new Date(`${val('expiryDate')}T23:59:59`)
            : undefined
        }
        onCancel={() => setPicker(null)}
        onConfirm={d => {
          const f = picker;
          setPicker(null);
          if (f)
            onChange({
              [f]: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
            });
        }}
      />
    </View>
  );
};

export default BatchDatesField;
