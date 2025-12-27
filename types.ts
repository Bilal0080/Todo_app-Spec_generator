
export enum TaskStatus {
  TODO = 'todo',
  IN_PROGRESS = 'in-progress',
  DONE = 'done'
}

export enum TaskPriority {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high'
}

export interface OERResource {
  title: string;
  url: string;
  description: string;
}

export interface TaskSpec {
  pythonCode: string;
  testCase: string;
  oerResources: OERResource[];
  oerError?: string;
  gistUrl?: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  tags: string[];
  createdAt: number;
  dueDate?: string;
  spec?: TaskSpec;
  isGenerating?: boolean;
}

export interface GroundingChunk {
  web?: {
    uri: string;
    title: string;
  };
}
