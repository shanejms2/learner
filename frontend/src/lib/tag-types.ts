export const MAX_TAGS_PER_DECK = 3;

export type Tag = {
  id: string;
  name: string;
};

export type TagWithCount = Tag & {
  topic_count: number;
};
