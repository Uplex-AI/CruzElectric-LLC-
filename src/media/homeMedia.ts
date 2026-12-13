export type AmbientClip = {
  src: string;
  srcMobile: string;
  poster: string;
  startAt?: number;
};

const CRUZ_CLIP = {
  src: '/assets/cruzelectric/hero-video.mp4',
  srcMobile: '/assets/cruzelectric/hero-video.mp4',
  poster: '/assets/cruzelectric/hero-poster.jpg',
  startAt: 0,
} as const;

export const HOME_MEDIA = {
  heroArrive: CRUZ_CLIP,
  heroWork: CRUZ_CLIP,
  companyWork: CRUZ_CLIP,
} as const satisfies Record<string, AmbientClip>;
