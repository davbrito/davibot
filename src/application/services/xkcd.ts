export interface XkcdComic {
  img?: string;
  title?: string;
  alt?: string;
  num?: number;
  year?: string;
  month?: string;
  day?: string;
}

export interface XkcdSource {
  getCurrent(): Promise<XkcdComic>;
  get(id: number): Promise<XkcdComic>;
  getRandom(): Promise<XkcdComic>;
}
