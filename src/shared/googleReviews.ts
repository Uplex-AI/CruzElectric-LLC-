export interface GoogleReview {
  id: string;
  reviewerName: string;
  initials: string;
  rating: number;
  relativeTime: string;
  quote: string;
  serviceLabel: string;
}

/** CruzElectric does not publish customer reviews. The carousel stays in the template and renders nothing. */
export const GOOGLE_REVIEWS: GoogleReview[] = [];
