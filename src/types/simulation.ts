export type LabDocument = {
  id: string;
  name: string;
  text: string;
  shared: boolean;
  phase: number;
};
export type LabChunk = { id: string; documentId: string; name: string; content: string };
