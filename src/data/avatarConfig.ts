import type { CoreMemberId } from '../types';

export type FaceShape = 'oval' | 'round' | 'square' | 'sharp';
export type HairStyle = 'short' | 'sidepart' | 'spiky' | 'curly' | 'bald';
export type HeightLevel = 'short' | 'medium' | 'tall';
export type BuildLevel = 'slim' | 'athletic' | 'stocky' | 'chubby';
export type HatStyle = 'none' | 'cap' | 'visor' | 'bucket' | 'beret';
export type SunglassesStyle = 'none' | 'aviator' | 'sport' | 'classic';
export type TopPattern = 'solid' | 'stripe' | 'collar';
export type BottomType = 'pants' | 'shorts';

export interface CustomAvatarConfig {
  skin: string;
  faceShape: FaceShape;
  hairStyle: HairStyle;
  hairColor: string;
  height: HeightLevel;
  build: BuildLevel;
  hatStyle: HatStyle;
  hatColor: string;
  sunglasses: SunglassesStyle;
  topColor: string;
  topTrim: string;
  topPattern: TopPattern;
  bottomType: BottomType;
  bottomColor: string;
  shoeColor: string;
}

export const SKIN_TONES = [
  { id: 'fair', label: '白皙', hex: '#F9D8BC' },
  { id: 'natural', label: '自然', hex: '#F3C7A2' },
  { id: 'warm', label: '健康小麦', hex: '#E3AC80' },
  { id: 'tan', label: '球场古铜', hex: '#C98A5B' },
  { id: 'deep', label: '热带深麦', hex: '#9E653E' },
];

export const FACE_SHAPES: { id: FaceShape; label: string }[] = [
  { id: 'oval', label: '标准鹅蛋' },
  { id: 'round', label: '圆润亲和' },
  { id: 'square', label: '硬朗方脸' },
  { id: 'sharp', label: '俊朗瓜子' },
];

export const HAIR_STYLES: { id: HairStyle; label: string }[] = [
  { id: 'short', label: '利落短发' },
  { id: 'sidepart', label: '经典偏分' },
  { id: 'spiky', label: '潮流碎发' },
  { id: 'curly', label: '蓬松卷发' },
  { id: 'bald', label: '光头大佬' },
];

export const HAIR_COLORS = [
  { label: '乌黑', hex: '#1D1D20' },
  { label: '深棕', hex: '#422B1D' },
  { label: '栗棕', hex: '#6F462C' },
  { label: '亚麻', hex: '#A88454' },
  { label: '酷炫银灰', hex: '#8B95A1' },
];

export const HEIGHT_OPTIONS: { id: HeightLevel; label: string; scaleY: number }[] = [
  { id: 'short', label: '娇小/偏矮', scaleY: 0.9 },
  { id: 'medium', label: '标准身高', scaleY: 1.0 },
  { id: 'tall', label: '高挑长腿', scaleY: 1.11 },
];

export const BUILD_OPTIONS: { id: BuildLevel; label: string; scaleX: number }[] = [
  { id: 'slim', label: '精瘦型', scaleX: 0.86 },
  { id: 'athletic', label: '匀称运动', scaleX: 1.0 },
  { id: 'stocky', label: '壮实宽肩', scaleX: 1.14 },
  { id: 'chubby', label: '圆润微胖', scaleX: 1.28 },
];

export const HAT_STYLES: { id: HatStyle; label: string }[] = [
  { id: 'cap', label: '运动鸭舌帽' },
  { id: 'visor', label: '巡回赛空顶帽' },
  { id: 'bucket', label: '热带渔夫帽' },
  { id: 'beret', label: '复古贝雷帽' },
  { id: 'none', label: '不戴帽子' },
];

export const SUNGLASSES_OPTIONS: { id: SunglassesStyle; label: string }[] = [
  { id: 'none', label: '不戴墨镜' },
  { id: 'sport', label: '运动风镜' },
  { id: 'aviator', label: '飞行员墨镜' },
  { id: 'classic', label: '复古黑框' },
];

export const TOP_PATTERNS: { id: TopPattern; label: string }[] = [
  { id: 'stripe', label: '胸前横条纹' },
  { id: 'collar', label: '大师赛拼色领' },
  { id: 'solid', label: '经典纯色' },
];

export const BOTTOM_TYPES: { id: BottomType; label: string }[] = [
  { id: 'pants', label: '修身长裤' },
  { id: 'shorts', label: '清凉短裤' },
];

export const CLOTHING_COLORS = [
  { label: '大师绿', hex: '#0E4D36', trim: '#E5C16C' },
  { label: '果岭金', hex: '#C59B42', trim: '#0E3B2B' },
  { label: '皇家蓝', hex: '#1D4ED8', trim: '#BFDBFE' },
  { label: '海湾青', hex: '#0F766E', trim: '#99F6E4' },
  { label: '优雅紫', hex: '#6D28D9', trim: '#DDD6FE' },
  { label: '活力橙', hex: '#C2410C', trim: '#FED7AA' },
  { label: '珊瑚红', hex: '#E11D48', trim: '#FECDD3' },
  { label: '极简白', hex: '#F8FAFC', trim: '#0E3B2B' },
  { label: '炫酷黑', hex: '#1E293B', trim: '#E5C16C' },
];

export const BOTTOM_COLORS = [
  { label: '象牙白', hex: '#F4F1E8' },
  { label: '经典卡其', hex: '#D6C3A1' },
  { label: '深藏青', hex: '#1E3A5F' },
  { label: '炭黑色', hex: '#1F2937' },
  { label: '浅雾灰', hex: '#CBD5E1' },
  { label: '军墨绿', hex: '#284638' },
];

export const DEFAULT_AVATARS: Record<CoreMemberId, CustomAvatarConfig> = {
  adx: {
    skin: '#F3C7A2',
    faceShape: 'sharp',
    hairStyle: 'sidepart',
    hairColor: '#1D1D20',
    height: 'tall',
    build: 'athletic',
    hatStyle: 'visor',
    hatColor: '#0B2F21',
    sunglasses: 'sport',
    topColor: '#0E4D36',
    topTrim: '#E5C16C',
    topPattern: 'stripe',
    bottomType: 'pants',
    bottomColor: '#F4F1E8',
    shoeColor: '#FFFFFF',
  },
  jhm: {
    skin: '#F2C6A0',
    faceShape: 'oval',
    hairStyle: 'short',
    hairColor: '#1D1D20',
    height: 'medium',
    build: 'athletic',
    hatStyle: 'cap',
    hatColor: '#1E3A8A',
    sunglasses: 'none',
    topColor: '#1D4ED8',
    topTrim: '#BFDBFE',
    topPattern: 'collar',
    bottomType: 'pants',
    bottomColor: '#CBD5E1',
    shoeColor: '#FFFFFF',
  },
  jmh: {
    skin: '#F3C7A2',
    faceShape: 'oval',
    hairStyle: 'short',
    hairColor: '#1D1D20',
    height: 'medium',
    build: 'athletic',
    hatStyle: 'cap',
    hatColor: '#0E3B2B',
    sunglasses: 'classic',
    topColor: '#C59B42',
    topTrim: '#0E3B2B',
    topPattern: 'stripe',
    bottomType: 'shorts',
    bottomColor: '#1F2937',
    shoeColor: '#FFFFFF',
  },
  csl: {
    skin: '#E3AC80',
    faceShape: 'square',
    hairStyle: 'spiky',
    hairColor: '#1D1D20',
    height: 'medium',
    build: 'stocky',
    hatStyle: 'cap',
    hatColor: '#134E4A',
    sunglasses: 'none',
    topColor: '#0F766E',
    topTrim: '#99F6E4',
    topPattern: 'stripe',
    bottomType: 'shorts',
    bottomColor: '#1E3A5F',
    shoeColor: '#FFFFFF',
  },
  clt: {
    skin: '#F3C7A2',
    faceShape: 'oval',
    hairStyle: 'sidepart',
    hairColor: '#422B1D',
    height: 'medium',
    build: 'slim',
    hatStyle: 'visor',
    hatColor: '#4C1D95',
    sunglasses: 'aviator',
    topColor: '#6D28D9',
    topTrim: '#DDD6FE',
    topPattern: 'collar',
    bottomType: 'pants',
    bottomColor: '#F4F1E8',
    shoeColor: '#FFFFFF',
  },
  lmz: {
    skin: '#E3AC80',
    faceShape: 'square',
    hairStyle: 'short',
    hairColor: '#1D1D20',
    height: 'tall',
    build: 'stocky',
    hatStyle: 'cap',
    hatColor: '#7C2D12',
    sunglasses: 'sport',
    topColor: '#C2410C',
    topTrim: '#FED7AA',
    topPattern: 'solid',
    bottomType: 'shorts',
    bottomColor: '#1F2937',
    shoeColor: '#FFFFFF',
  },
  lj: {
    skin: '#F3C7A2',
    faceShape: 'round',
    hairStyle: 'curly',
    hairColor: '#422B1D',
    height: 'short',
    build: 'chubby',
    hatStyle: 'bucket',
    hatColor: '#FDE68A',
    sunglasses: 'classic',
    topColor: '#E11D48',
    topTrim: '#FECDD3',
    topPattern: 'stripe',
    bottomType: 'shorts',
    bottomColor: '#D6C3A1',
    shoeColor: '#FFFFFF',
  },
};

export function getHeightScale(h: HeightLevel): number {
  return HEIGHT_OPTIONS.find((x) => x.id === h)?.scaleY ?? 1.0;
}

export function getBuildScale(b: BuildLevel): number {
  return BUILD_OPTIONS.find((x) => x.id === b)?.scaleX ?? 1.0;
}

export function resolveAvatar(
  playerId: string,
  overrides?: Record<string, Partial<CustomAvatarConfig>>,
): CustomAvatarConfig {
  const base = DEFAULT_AVATARS[playerId as CoreMemberId] ?? DEFAULT_AVATARS.jmh;
  const custom = overrides?.[playerId];
  return custom ? { ...base, ...custom } : base;
}
