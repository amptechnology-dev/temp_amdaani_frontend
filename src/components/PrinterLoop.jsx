import React, {memo, useEffect, useMemo, useRef} from 'react';
import {Animated, Easing, StyleSheet, View} from 'react-native';
import Svg, {Circle, Path, Rect} from 'react-native-svg';
import LinearGradient from 'react-native-linear-gradient';
import BillExamples from './BillExamples';

const bands = 6;
const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => x ** 3 * (10 + x * (6 * x - 15));

// Sample the printer trajectories once. Native interpolation runs every frame.
function travel(clock, thermal, width) {
  const times = Array.from({length:201}, (_, i) => i / 100);
  const path = times.map(t => {
    const phase = thermal ? t - 1 : t > 1.4 ? t - 2 : t;
    const incoming = clamp((phase + 0.28) / 0.28);
    const outgoing = clamp((phase - 0.72) / 0.28);
    // Both printers follow the same easing curve, one viewport apart.
    const x = smooth(outgoing) + smooth(incoming) - 1;
    const settle = phase < 0 ? 0 : Math.exp(-phase * 26) * Math.sin(phase * 28) ** 2;
    return {x:width * x + 1.6 * settle, tilt:-0.65 * settle - smooth(outgoing) * 0.45,
      visible:Math.abs(x) < 0.99 ? 1 : 0};
  });
  const curve = (name, unit = '') => clock.interpolate({
    inputRange:times, outputRange:path.map(p => unit ? p[name] + unit : p[name]),
  });
  return {opacity:curve('visible'), transform:[{translateX:curve('x')},{rotate:curve('tilt','deg')}]};
}

function Machine({thermal, width}) {
  const accent = thermal ? '#38E4D6' : '#1968EB';
  return (
    <View style={{width,height:width * 0.55}}>
      <LinearGradient colors={thermal ? ['#627891','#233249','#122139'] : ['#FFFFFF','#E6EDF7','#ADBED6']}
        style={[StyleSheet.absoluteFill,{borderRadius:width * 0.085}]} />
      <Svg width="100%" height="100%" viewBox="0 0 250 137.5">
        <Path d="M3 37L17 12Q21 4 34 4H216Q229 4 233 12L247 37Z"
          fill={thermal ? '#51667D' : '#F7FAFF'}/>
        <Path d="M21 29L29 12H221L229 29Z" fill={thermal ? '#25354A' : '#D3DFEE'}/>
        <Path d="M32 25L36 14H214L218 25Z" fill={thermal ? '#344A63' : '#FFFFFF'}/>
        <Rect x="1" y="36" width="248" height="7" rx="3" fill="#122440" opacity={0.74}/>
        <Path d="M7 44H243" stroke="#FFFFFF" opacity={0.6}/>
        <Rect x="17" y="52" width="57" height="23" rx="6" fill="#13243D"/>
        <Rect x="21" y="56" width="35" height="15" rx="3" fill={accent}/>
        <Path d="M25 61H50M25 66H41" stroke="#FFFFFF" opacity={0.8} strokeWidth="2"/>
        <Circle cx="65" cy="64" r="4" fill="#758FAE"/>
        <Circle cx="223" cy="63" r="9" fill="#15283F"/>
        <Path d="M223 57v6m-4-3a5 5 0 1 0 8 0" stroke="#66F9BD" strokeWidth="1.7" fill="none"/>
        <Circle cx="202" cy="63" r="2.7" fill={accent}/>
        <Circle cx="192" cy="63" r="2.7" fill="#93A8BF"/>
        <Rect x="18" y="85" width="214" height="40" rx="9" fill="#304562"/>
        <Rect x="22" y="88" width="206" height="29" rx="7" fill="#0A1426"/>
        <Path d="M30 109H220L235 134H15Z" fill={thermal ? '#304056' : '#8299B7'}/>
        <Path d="M20 132H230" stroke="#C3D5EF" strokeWidth="2" opacity={0.65}/>
        <Path d="M28 94H222" stroke="#536D8F" strokeWidth="3" strokeLinecap="round"/>
      </Svg>
    </View>
  );
}

// Integrate the projected length of each strip from the roller to the loose edge.
// Adjacent strips share endpoints, so the tip can flex without detaching at the slot.
function paperMotion(clock, thermal, length) {
  const step = length / bands;
  const times = Array.from({length:81}, (_, i) => i / 80 + (thermal ? 1 : 0));
  const frames = times.map((_, i) => {
    const t = i / 80;
    const progress = smooth(clamp((t - 0.045) / 0.54));
    const free = length * progress;
    const curl = thermal ? 0.95 : 0.52;
    const flutter = Math.sin(t * 27) * Math.exp(-Math.max(0, t - 0.55) * 16);
    const drag = smooth(clamp((t - 0.72) / 0.28));
    let y = free - length;
    let x = 0;
    return Array.from({length:bands}, (unused, index) => {
      const d = clamp((free - length + (index + 0.5) * step) / length);
      const bend = 0.86 * Math.exp(-d * 7) - curl * d ** 3 + flutter * d * 0.19;
      // Only the exposed portion bends. Unfed paper stays behind the roller.
      const exposed = clamp((free - length + (index + 1) * step) / step);
      const dy = step * (1 - exposed * (1 - Math.cos(bend)));
      const dx = step * (d * (flutter * 0.055 - drag * 0.38) + (thermal ? 0.09 : 0.02) * d ** 2);
      const pose = {y:y + (dy - step) / 2, x:x + dx / 2,
        scale:(dy + 0.7) / step, skew:Math.atan2(dx,dy) * 180 / Math.PI + 'deg',
        shade:0.24 * Math.abs(bend)};
      x += dx;
      y += dy;
      return pose;
    });
  });
  if (!thermal) {
    // Reset only after the office printer is fully outside the viewport.
    times.push(1.02, 1.1);
    frames.push(frames[80], frames[0]);
  }
  return Array.from({length:bands}, (_, index) => {
    const value = key => clock.interpolate({inputRange:times,
      outputRange:frames.map(frame => frame[index][key]), extrapolate:'clamp'});
    return {transform:[{translateX:value('x')},{translateY:value('y')},
      {skewX:value('skew')},{scaleY:value('scale')}], shade:value('shade')};
  });
}

const Printer = memo(function Printer({thermal = false, clock, width, height}) {
  const machine = 0.9 * Math.min(thermal ? 206 : 292, width * (thermal ? 0.54 : 0.76),
    (height - 12) / (thermal ? 1.37 : 1.06));
  const paper = machine * (thermal ? 0.61 : 0.73);
  const length = paper * (thermal ? 194 / 128 : 188 / 209);
  const movement = useMemo(() => travel(clock,thermal,width),[clock,thermal,width]);
  const strips = useMemo(() => paperMotion(clock,thermal,length),[clock,thermal,length]);
  return (
    <Animated.View style={[s.printer,movement]}>
      <View style={[s.shadow,{width:machine * 0.94,top:machine * 0.51}]} />
      <View renderToHardwareTextureAndroid shouldRasterizeIOS>
        <Machine thermal={thermal} width={machine} />
      </View>
      <View style={[s.output,{top:machine * 0.385,height:length + 2}]}>
        {strips.map(({transform,shade},index) => (
          <Animated.View key={index} style={{position:'absolute',overflow:'hidden',width:paper,transform}}>
            <View renderToHardwareTextureAndroid shouldRasterizeIOS>
              <BillExamples paper={thermal ? 'thermal' : 'invoice'} band={index} bands={bands} />
            </View>
            <Animated.View style={[StyleSheet.absoluteFill,s.shading,{opacity:shade}]} />
          </Animated.View>
        ))}
        <LinearGradient colors={['rgba(10,25,52,0.38)','rgba(10,25,52,0)']}
          style={{width:paper,height:machine * 0.045}} />
      </View>
    </Animated.View>
  );
});

export default memo(function PrinterLoop({width,height,motion}) {
  const clock = useRef(new Animated.Value(0)).current;
  const arrival = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!motion) {
      arrival.setValue(1);
      clock.setValue(0.7);
      return;
    }
    arrival.setValue(0);
    clock.setValue(0);
    const native = {useNativeDriver:true, isInteraction:false};
    const loop = Animated.loop(Animated.timing(clock, {
      ...native, toValue:2, duration:6200, easing:Easing.linear,
    }));
    const enter = Animated.timing(arrival, {
      ...native, delay:200, toValue:1, duration:790, easing:Easing.bezier(0.32,0,0.19,1),
    });
    enter.start(({finished}) => { if (finished) loop.start(); });
    return () => { enter.stop(); loop.stop(); };
  }, [arrival,clock,motion]);
  return (
    <Animated.View testID="billing-printers" pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[s.track,{height:height * 0.46,top:height * 0.26, transform:[{
        translateX:arrival.interpolate({inputRange:[0,1],outputRange:[-width,0]}),
      }]}]}>
      <Printer clock={clock} width={width} height={height * 0.46} />
      <Printer thermal clock={clock} width={width} height={height * 0.46} />
    </Animated.View>
  );
});

const s = StyleSheet.create({
  track:{position:'absolute',left:0,right:0,overflow:'hidden'},
  printer:{position:'absolute',top:0,width:'100%',alignItems:'center'},
  output:{position:'absolute',width:'100%',alignItems:'center',overflow:'hidden'},
  shading:{backgroundColor:'#405777'},
  shadow:{position:'absolute',height:16,borderRadius:100,backgroundColor:'rgba(32,51,105,0.14)'},
});
