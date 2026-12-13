import { StageConfig, StageId } from '../types';

export const STAGES: Record<StageId, StageConfig> = {
  tokyo: {
    id: 'tokyo',
    label: '東京・丸の内',
    shortLabel: '東京',
    subLabel: '丸の内・中央プラザー / TOKYO METRO',
    badgeText: 'TOKYO METRO',
    defaultWeather: 'sunset',
  },
  hakone: {
    id: 'hakone',
    label: '箱根・峠',
    shortLabel: '箱根(山)',
    subLabel: '芦ノ湖スカイライン / HAKONE TOUGE',
    badgeText: 'TOUGE • 山岳',
    defaultWeather: 'noon',
  },
  shonan: {
    id: 'shonan',
    label: '湘南・海 R134',
    shortLabel: '湘南(海)',
    subLabel: '相模湾シーサイド / SHONAN COAST',
    badgeText: 'OCEAN • R134',
    defaultWeather: 'noon',
  },
  ginza: {
    id: 'ginza',
    label: '銀座・ナイト',
    shortLabel: '銀座(夜)',
    subLabel: '銀座ナイトメトロポリス / GINZA NIGHT',
    badgeText: 'GINZA NIGHT',
    defaultWeather: 'twilight',
  },
  wangan: {
    id: 'wangan',
    label: '湾岸・サイバースカイライン',
    shortLabel: '湾岸(光)',
    subLabel: '東京湾ネオンハイウェイ / WANGAN SKYWAY',
    badgeText: 'WANGAN • SKYWAY',
    defaultWeather: 'twilight',
  },
  fuji: {
    id: 'fuji',
    label: '富士・雪氷ドリフト峠',
    shortLabel: '富士(雪)',
    subLabel: 'Mt.FUJI 雪氷ワインディング / ICE TOUGE',
    badgeText: 'MT.FUJI • ICE',
    defaultWeather: 'sunset',
  },
  stunt: {
    id: 'stunt',
    label: 'お台場・メガスタントパーク',
    shortLabel: 'スタント',
    subLabel: '巨大ジャンプ＆ブースト / MEGA STUNT ARENA',
    badgeText: 'MEGA STUNT',
    defaultWeather: 'noon',
  },
};

export const STAGE_ORDER: StageId[] = ['tokyo', 'hakone', 'shonan', 'ginza', 'wangan', 'fuji', 'stunt'];

const STAGE_COORDS: Record<StageId, { lat: number; lon: number; baseAlt: number }> = {
  tokyo: { lat: 35.678, lon: 139.765, baseAlt: 3.0 },
  hakone: { lat: 35.1848, lon: 139.0485, baseAlt: 720.0 },
  shonan: { lat: 35.3055, lon: 139.5005, baseAlt: 2.0 },
  ginza: { lat: 35.6718, lon: 139.7652, baseAlt: 3.5 },
  wangan: { lat: 35.6365, lon: 139.763, baseAlt: 16.0 },
  fuji: { lat: 35.3606, lon: 138.7274, baseAlt: 1450.0 },
  stunt: { lat: 35.625, lon: 139.775, baseAlt: 4.0 },
};

export function localToStageLatLon(
  stageId: StageId,
  x: number,
  z: number,
  y: number
): { lat: number; lon: number; altitudeM: number } {
  const ref = STAGE_COORDS[stageId];
  return {
    lat: ref.lat - z / 110950,
    lon: ref.lon + x / 90500,
    altitudeM: ref.baseAlt + y,
  };
}
