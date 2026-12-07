'use strict';
/*
 * GoStream protocol (GSP) used by OSEE GoStream switchers (Deck, Duet, Duet 8 ISO, Omni 12 ISO).
 * TCP, default port 19010. Each packet:
 *   0xEB 0xA6 | kind | length (uint16 LE = payload bytes + 2) | payload | CRC-16/Modbus (uint16 LE)
 * kind 0 = JSON {id, type, value}. Other kinds carry raw file bytes (as OSEE's own software does):
 * 1 = streaming settings, 2 = profile, 3 = still picture (sent between stillBegin and stillEnd).
 * The CRC covers every byte before it. type is 'get', 'set' or 'pus' (a push from the switcher).
 * Several packets can arrive in one TCP chunk and a packet can be split across chunks.
 */
const DEFAULT_PORT = 19010;
const HEAD1 = 0xeb;
const HEAD2 = 0xa6;
const HEADER = 5;

function crc16modbus(buf) {
  let crc = 0xffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let b = 0; b < 8; b++) crc = crc & 1 ? (crc >>> 1) ^ 0xa001 : crc >>> 1;
  }
  return crc & 0xffff;
}

function encode(id, type, value) {
  const msg = { id: String(id), type: String(type) };
  if (value !== undefined) msg.value = Array.isArray(value) ? value : [value];
  const json = Buffer.from(JSON.stringify(msg), 'utf8');
  const pkt = Buffer.alloc(HEADER + json.length + 2);
  pkt[0] = HEAD1;
  pkt[1] = HEAD2;
  pkt[2] = 0;
  pkt.writeUInt16LE(json.length + 2, 3);
  json.copy(pkt, HEADER);
  pkt.writeUInt16LE(crc16modbus(pkt.subarray(0, pkt.length - 2)), pkt.length - 2);
  return pkt;
}

/** A raw-data packet (kind 1-3), e.g. one piece of a still picture. */
function encodeRaw(kind, data) {
  const pkt = Buffer.alloc(HEADER + data.length + 2);
  pkt[0] = HEAD1;
  pkt[1] = HEAD2;
  pkt[2] = kind;
  pkt.writeUInt16LE(data.length + 2, 3);
  Buffer.from(data).copy(pkt, HEADER);
  pkt.writeUInt16LE(crc16modbus(pkt.subarray(0, pkt.length - 2)), pkt.length - 2);
  return pkt;
}

/** Streaming parser: push(chunk) returns the complete messages found so far. */
function createParser() {
  let buf = Buffer.alloc(0);
  return {
    push(chunk) {
      buf = buf.length ? Buffer.concat([buf, chunk]) : Buffer.from(chunk);
      const out = [];
      for (;;) {
        let start = -1;
        for (let i = 0; i + 1 < buf.length; i++) {
          if (buf[i] === HEAD1 && buf[i + 1] === HEAD2) {
            start = i;
            break;
          }
        }
        if (start < 0) {
          // keep a trailing 0xEB in case the next chunk starts with 0xA6
          buf = buf.length && buf[buf.length - 1] === HEAD1 ? buf.subarray(buf.length - 1) : Buffer.alloc(0);
          break;
        }
        if (start > 0) buf = buf.subarray(start);
        if (buf.length < HEADER) break;
        const len = buf.readUInt16LE(3);
        if (len < 2 || len > 60000) {
          buf = buf.subarray(2); // not a real header; resync
          continue;
        }
        if (buf.length < HEADER + len) break;
        const pkt = buf.subarray(0, HEADER + len);
        buf = buf.subarray(HEADER + len);
        const crc = pkt.readUInt16LE(pkt.length - 2);
        if (crc !== crc16modbus(pkt.subarray(0, pkt.length - 2))) continue;
        if (pkt[2] !== 0) {
          // raw file bytes (still picture, profile...): handed on as they are
          out.push({ bin: pkt[2], data: Buffer.from(pkt.subarray(HEADER, pkt.length - 2)) });
          continue;
        }
        try {
          const m = JSON.parse(pkt.subarray(HEADER, pkt.length - 2).toString('utf8'));
          if (m && typeof m.id === 'string') {
            if (m.value !== undefined && !Array.isArray(m.value)) m.value = [m.value];
            out.push(m);
          }
        } catch (e) {
          /* ignore a packet that is not JSON */
        }
      }
      return out;
    },
  };
}

/* Commands whose first value is an index or source id (key 1, window 3, In 2...).
   The booth app remembers the latest value of each of these per index. */
const INDEXED = new Set([
  'audioMixerAiNoiseReduction', 'audioMixerCompressor', 'audioMixerCompressorEnable', 'audioMixerDeEsser',
  'audioMixerDeEsserEnable', 'audioMixerDelay', 'audioMixerEQBand', 'audioMixerEQBandEnable',
  'audioMixerEQEnable', 'audioMixerEffectEnable', 'audioMixerEnable', 'audioMixerFader', 'audioMixerHPF',
  'audioMixerHPFEnable', 'audioMixerHeadphone', 'audioMixerInput', 'audioMixerInputRange', 'audioMixerLimiter',
  'audioMixerLimiterEnable', 'audioMixerMicMerge', 'audioMixerMicType', 'audioMixerMicTypeList',
  'audioMixerNoiseGate', 'audioMixerNoiseGateEnable', 'audioMixerOutSource', 'audioMixerOutSourceRange',
  'audioMixerPanning', 'audioMonoToStereo', 'autoSwitchingAudio', 'autoSwitchingAudioSource',
  'autoSwitchingAudioThreshold', 'auxType', 'auxTypeRange', 'browser', 'chromaBackground',
  'chromaCurrentColor', 'chromaFillSource', 'chromaForeground', 'chromaKeyEdge', 'chromaMaskEnable',
  'chromaMaskHEnd', 'chromaMaskHStart', 'chromaMaskVEnd', 'chromaMaskVStart', 'chromaResize',
  'chromaSMPXPosition', 'chromaSMPYPosition', 'chromaSample', 'chromaSize', 'chromaXPosition',
  'chromaYPosition', 'colorBrightness', 'colorHue', 'colorSaturation', 'colorSpace', 'colorSpaceRange',
  'createGroup', 'diskFormat', 'dskClip', 'dskEnable', 'dskFillSource', 'dskGain', 'dskInvert', 'dskKeySource',
  'dskMaskEnable', 'dskMaskHEnd', 'dskMaskHStart', 'dskMaskVEnd', 'dskMaskVStart', 'dskOnAir',
  'dskPreMultipliedKey', 'dskRate', 'dskResize', 'dskSize', 'dskXPosition', 'dskYPosition', 'hdmiScalerPreset',
  'hdmiScalingEdit', 'hdmiScalingSize', 'hdmiScalingXPosition', 'hdmiScalingYPosition',
  'inputExternalPortType', 'inputExternalPortTypeRange', 'inputModeSource', 'inputModeSourceRange',
  'joinGroup', 'keyEnable', 'keyOnAir', 'keyType', 'landscapeInputRotate', 'liveStreamOutputEnable',
  'liveStreamOutputKey', 'liveStreamOutputServiceName', 'liveStreamOutputStatus', 'liveStreamOutputUrl',
  'longName', 'lumaClip', 'lumaFillSource', 'lumaGain', 'lumaInvert', 'lumaKeySource', 'lumaMaskEnable',
  'lumaMaskHEnd', 'lumaMaskHStart', 'lumaMaskVEnd', 'lumaMaskVStart', 'lumaPreMultipliedKey', 'lumaResize',
  'lumaSize', 'lumaXPosition', 'lumaYPosition', 'macroInfo', 'macroRecordStart', 'marker', 'mediaPlayer',
  'mediaPlayerTypeList', 'meterEnable', 'moveGroup', 'multiSourceName', 'multiSourceWindowBorderBrightness',
  'multiSourceWindowBorderHue', 'multiSourceWindowBorderSaturation', 'multiSourceWindowBorderWidth',
  'multiSourceWindowCornerRadius', 'multiSourceWindowCropBottom', 'multiSourceWindowCropEnable',
  'multiSourceWindowCropLeft', 'multiSourceWindowCropRight', 'multiSourceWindowCropTop',
  'multiSourceWindowEnable', 'multiSourceWindowSize', 'multiSourceWindowSource', 'multiSourceWindowXPosition',
  'multiSourceWindowYPosition', 'multiViewWindow', 'multiViewWindowsSourceList', 'ndiSource', 'outSource',
  'outSourceRange', 'patternBorderColorBrightness', 'patternBorderColorHue', 'patternBorderColorSaturation',
  'patternBorderEnable', 'patternBorderWidth', 'patternFillSource', 'patternMaskEnable', 'patternMaskHEnd',
  'patternMaskHStart', 'patternMaskVEnd', 'patternMaskVStart', 'patternResize', 'patternSize',
  'patternWipeIndex', 'patternWipeSize', 'patternWipeSoftness', 'patternWipeSymmetry', 'patternWipeXPosition',
  'patternWipeYPosition', 'patternXPosition', 'patternYPosition', 'pipBorderColorBrightness',
  'pipBorderColorHue', 'pipBorderColorSaturation', 'pipBorderEnable', 'pipBorderWidth', 'pipFillSource',
  'pipMaskEnable', 'pipMaskHEnd', 'pipMaskHStart', 'pipMaskVEnd', 'pipMaskVStart', 'pipSize', 'pipXPosition',
  'pipYPosition', 'playFileName', 'playGroups', 'playOpen', 'playPause', 'playProgress', 'playStatus',
  'playbackCutLogic', 'playbackMode', 'playbackRepeat', 'ptzInfo', 'ptzPreset', 'recordISOChannel',
  'removeGroup', 'renameGroup', 'renameScene', 'rtmpPullInputBufferDuration', 'rtmpPullInputKey',
  'rtmpPullInputUrl', 'rtmpPullInputValue', 'rtmpPushInputBufferDuration', 'rtmpPushInputKey',
  'rtmpPushInputUrl', 'rtmpPushInputValue', 'shortName', 'srtCallerInputBufferDuration',
  'srtCallerInputIpAddress', 'srtCallerInputPort', 'srtCallerInputStreamId', 'srtCallerInputValue',
  'srtListenerInputBufferDuration', 'srtListenerInputIpAddress', 'srtListenerInputPort',
  'srtListenerInputValue', 'still', 'stillXPosition', 'stillYPosition', 'writeScene'
]);

function cacheKey(m) {
  if (INDEXED.has(m.id) && Array.isArray(m.value) && m.value.length >= 2) return m.id + '|' + JSON.stringify(m.value[0]);
  return m.id;
}

module.exports = { DEFAULT_PORT, crc16modbus, encode, encodeRaw, createParser, cacheKey, INDEXED };
