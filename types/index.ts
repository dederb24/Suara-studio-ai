export type ProjectType = "single" | "multi";

export type SpeechStyleId =
  | "natural" | "ceria" | "sedih" | "puitis" | "profesional" | "tegas"
  | "santai" | "berbisik" | "dokumenter" | "storytelling" | "berita" | "edukatif";

export type PaceId = "sangat-lambat" | "lambat" | "normal" | "cepat" | "sangat-cepat";

export type Gender = "female" | "male";

export interface CharacterSettings {
  id: string;
  name: string;
  gender: Gender;
  voice: string;
  language: string;
  emotion: string;
  style: SpeechStyleId;
  pace: PaceId;
  /** Model dikunci per karakter agar suara tidak berubah tanpa persetujuan. */
  model: string;
  locked?: boolean;
}

export interface DialogLine {
  index: number;
  speakerId: string;
  text: string;
  /** Waktu dari naskah, dalam detik. null = otomatis. */
  manualStart: number | null;
}

export interface TimelineItem {
  speakerId: string;
  speakerName: string;
  text: string;
  start: number;
  end: number;
  manual: boolean;
}

export interface LibraryItem {
  id: string;
  name: string;
  type: ProjectType;
  createdAt: number;
  duration: number;
  blob: Blob;
  timeline?: TimelineItem[];
}

export interface AppSettings {
  model: string;
  voice: string;
  language: string;
  style: SpeechStyleId;
  mp3Kbps: number;
}
