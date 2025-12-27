
import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Task, TaskStatus, TaskSpec, TaskPriority } from './types';
import { 
  PlusIcon, CodeIcon, BookOpenIcon, TrashIcon, TerminalIcon, 
  CalendarIcon, EditIcon, XIcon, CheckIcon, FilterIcon, SortIcon, AlertTriangleIcon,
  GithubIcon, UndoIcon, RedoIcon
} from './components/Icons';
import { generateTaskSpec } from './services/geminiService';
import CodeBlock from './components/CodeBlock';

interface Toast {
  message: string;
  type: 'error' | 'success' | 'info';
  action?: {
    label: string;
    onClick: () => void;
  };
}

interface HistoryState {
  past: Task[][];
  present: Task[];
  future: Task[][];
}

const App: React.FC = () => {
  // History management
  const [history, setHistory] = useState<HistoryState>({
    past: [],
    present: [],
    future: []
  });

  const tasks = history.present;

  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDesc, setNewTaskDesc] = useState('');
  const [newTaskDueDate, setNewTaskDueDate] = useState('');
  const [newTaskTags, setNewTaskTags] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>(TaskPriority.MEDIUM);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [toast, setToast] = useState<Toast | null>(null);

  // GitHub integration state
  const [githubToken, setGithubToken] = useState<string>(localStorage.getItem('specflow_gh_token') || '');
  const [isShowingGhModal, setIsShowingGhModal] = useState(false);
  const [isCreatingGist, setIsCreatingGist] = useState(false);
  const [ghTokenError, setGhTokenError] = useState<string | null>(null);

  // Animation states
  const [isAnimatingDone, setIsAnimatingDone] = useState(false);

  // Filter & Sort state
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [priorityFilter, setPriorityFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<string>('newest');

  // Edit states
  const [isEditing, setIsEditing] = useState(false);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editDueDate, setEditDueDate] = useState('');
  const [editTags, setEditTags] = useState('');
  const [editPriority, setEditPriority] = useState<TaskPriority>(TaskPriority.MEDIUM);

  // Deletion Confirmation state
  const [taskIdToDelete, setTaskIdToDelete] = useState<string | null>(null);

  // Load from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem('specflow_tasks');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        setHistory({
          past: [],
          present: parsed,
          future: []
        });
      } catch (e) {
        console.error("Failed to parse tasks", e);
      }
    }
  }, []);

  // Save to localStorage whenever present tasks change
  useEffect(() => {
    localStorage.setItem('specflow_tasks', JSON.stringify(tasks));
  }, [tasks]);

  const updateTasksWithHistory = useCallback((newTasks: Task[]) => {
    setHistory(prev => ({
      past: [...prev.past, prev.present].slice(-20), // Limit history to last 20 states
      present: newTasks,
      future: []
    }));
  }, []);

  const undo = useCallback(() => {
    setHistory(prev => {
      if (prev.past.length === 0) return prev;
      const previous = prev.past[prev.past.length - 1];
      const newPast = prev.past.slice(0, prev.past.length - 1);
      return {
        past: newPast,
        present: previous,
        future: [prev.present, ...prev.future]
      };
    });
  }, []);

  const redo = useCallback(() => {
    setHistory(prev => {
      if (prev.future.length === 0) return prev;
      const next = prev.future[0];
      const newFuture = prev.future.slice(1);
      return {
        past: [...prev.past, prev.present],
        present: next,
        future: newFuture
      };
    });
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        if (e.shiftKey) {
          redo();
        } else {
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key === 'y') {
        redo();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [undo, redo]);

  const showToast = (message: string, type: 'error' | 'success' | 'info' = 'info', action?: Toast['action']) => {
    setToast({ message, type, action });
    if (!action) {
      setTimeout(() => setToast(null), 4000);
    }
  };

  const parseTags = (tagString: string): string[] => {
    return tagString
      .split(',')
      .map(t => t.trim())
      .filter(t => t !== '')
      .map(t => t.toLowerCase());
  };

  const addTask = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim()) {
      showToast("Task title is required", "error");
      return;
    }

    const newTask: Task = {
      id: crypto.randomUUID(),
      title: newTaskTitle,
      description: newTaskDesc,
      status: TaskStatus.TODO,
      priority: newTaskPriority,
      tags: parseTags(newTaskTags),
      createdAt: Date.now(),
      dueDate: newTaskDueDate || undefined,
    };

    updateTasksWithHistory([newTask, ...tasks]);
    setNewTaskTitle('');
    setNewTaskDesc('');
    setNewTaskDueDate('');
    setNewTaskTags('');
    setNewTaskPriority(TaskPriority.MEDIUM);
    setSelectedTaskId(newTask.id);
    showToast("Task created successfully", "success");
  };

  const removeTaskRequest = (id: string) => {
    setTaskIdToDelete(id);
  };

  const confirmRemoveTask = () => {
    if (taskIdToDelete) {
      const task = tasks.find(t => t.id === taskIdToDelete);
      updateTasksWithHistory(tasks.filter(t => t.id !== taskIdToDelete));
      if (selectedTaskId === taskIdToDelete) setSelectedTaskId(null);
      setTaskIdToDelete(null);
      showToast(`Deleted "${task?.title}"`, "info");
    }
  };

  const cancelRemoveTask = () => {
    setTaskIdToDelete(null);
  };

  const updateTaskStatus = (id: string, status: TaskStatus) => {
    updateTasksWithHistory(tasks.map(t => t.id === id ? { ...t, status } : t));
    
    if (status === TaskStatus.DONE) {
      setIsAnimatingDone(true);
      setTimeout(() => setIsAnimatingDone(false), 800);
    }
    
    showToast(`Status updated to ${status.replace('-', ' ')}`, "info");
  };

  const handleGenerateSpec = async (task: Task) => {
    if (task.isGenerating) return;

    setHistory(prev => ({
      ...prev,
      present: prev.present.map(t => t.id === task.id ? { ...t, isGenerating: true } : t)
    }));
    
    showToast(`Generating spec for "${task.title}"...`, "info");

    try {
      const spec = await generateTaskSpec(task.title, task.description);
      updateTasksWithHistory(tasks.map(t => t.id === task.id ? { ...t, spec, isGenerating: false } : t));
      
      if (spec.oerError && spec.oerResources.length === 0) {
        showToast("Code generated, but learning resources were unavailable", "info");
      } else {
        showToast("Specification generated successfully", "success");
      }
    } catch (error: any) {
      console.error("Generation error:", error);
      setHistory(prev => ({
        ...prev,
        present: prev.present.map(t => t.id === task.id ? { ...t, isGenerating: false } : t)
      }));
      showToast(error.message || "Engine failure: check connectivity and API credentials", "error");
    }
  };

  const handleCreateGist = async (task: Task) => {
    if (!task.spec) return;
    if (!githubToken) {
      setIsShowingGhModal(true);
      return;
    }

    setIsCreatingGist(true);
    showToast("Sharing with GitHub...", "info");

    try {
      const fileNamePrefix = task.title.toLowerCase().replace(/\s+/g, '_');
      const files: Record<string, { content: string }> = {
        [`${fileNamePrefix}.py`]: { content: task.spec.pythonCode },
        [`test_${fileNamePrefix}.py`]: { content: task.spec.testCase }
      };

      const response = await fetch('https://api.github.com/gists', {
        method: 'POST',
        headers: {
          'Authorization': `token ${githubToken}`,
          'Accept': 'application/vnd.github.v3+json',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          description: `SpecFlow Generation: ${task.title}\nDescription: ${task.description || 'No description provided.'}`,
          public: false,
          files
        })
      });

      if (!response.ok) {
        throw new Error("GitHub API error. Check if your token is valid and has 'gist' scope.");
      }

      const data = await response.json();
      const gistUrl = data.html_url;

      updateTasksWithHistory(tasks.map(t => t.id === task.id ? { ...t, spec: { ...t.spec!, gistUrl } } : t));
      setIsCreatingGist(false);
      
      showToast("Gist created!", "success", {
        label: "View Gist",
        onClick: () => window.open(gistUrl, '_blank')
      });
    } catch (error: any) {
      console.error("Gist error:", error);
      setIsCreatingGist(false);
      showToast(error.message || "Failed to create Gist", "error");
    }
  };

  const validateAndSaveGhToken = (token: string) => {
    if (!token.trim()) {
      setGhTokenError("Token cannot be empty.");
      return;
    }
    if (!token.startsWith('ghp_')) {
      setGhTokenError("Classic Personal Access Tokens typically start with 'ghp_'. Please verify.");
      return;
    }
    
    setGhTokenError(null);
    localStorage.setItem('specflow_gh_token', token);
    setGithubToken(token);
    setIsShowingGhModal(false);
    showToast("GitHub token saved", "success");
  };

  const startEditing = (task: Task) => {
    setEditTitle(task.title);
    setEditDesc(task.description);
    setEditDueDate(task.dueDate || '');
    setEditTags((task.tags || []).join(', '));
    setEditPriority(task.priority);
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
  };

  const saveEdit = () => {
    if (!selectedTaskId) return;
    updateTasksWithHistory(tasks.map(t => 
      t.id === selectedTaskId 
        ? { 
            ...t, 
            title: editTitle, 
            description: editDesc, 
            dueDate: editDueDate || undefined, 
            priority: editPriority,
            tags: parseTags(editTags)
          } 
        : t
    ));
    setIsEditing(false);
    showToast("Task updated", "success");
  };

  // Get all unique tags for the filter dropdown
  const allUniqueTags = useMemo(() => {
    const tags = new Set<string>();
    tasks.forEach(task => {
      (task.tags || []).forEach(tag => tags.add(tag));
    });
    return Array.from(tags).sort();
  }, [tasks]);

  const filteredAndSortedTasks = useMemo(() => {
    let result = [...tasks];

    // Status Filter
    if (statusFilter !== 'all') {
      result = result.filter(t => t.status === statusFilter);
    }

    // Priority Filter
    if (priorityFilter !== 'all') {
      result = result.filter(t => t.priority === priorityFilter);
    }

    // Tag Filter
    if (tagFilter !== 'all') {
      result = result.filter(t => (t.tags || []).includes(tagFilter));
    }

    // Sort
    result.sort((a, b) => {
      if (sortBy === 'newest') return b.createdAt - a.createdAt;
      if (sortBy === 'oldest') return a.createdAt - b.createdAt;
      if (sortBy === 'due-soon') {
        if (!a.dueDate) return 1;
        if (!b.dueDate) return -1;
        return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
      }
      return 0;
    });

    return result;
  }, [tasks, statusFilter, priorityFilter, tagFilter, sortBy]);

  const selectedTask = tasks.find(t => t.id === selectedTaskId);
  const taskToRemove = tasks.find(t => t.id === taskIdToDelete);

  // Auto-close editing if selected task changes
  useEffect(() => {
    setIsEditing(false);
  }, [selectedTaskId]);

  const getPriorityColor = (priority: TaskPriority) => {
    switch (priority) {
      case TaskPriority.HIGH: return 'text-red-400';
      case TaskPriority.MEDIUM: return 'text-yellow-400';
      case TaskPriority.LOW: return 'text-blue-400';
      default: return 'text-slate-400';
    }
  };

  const getTagColor = (tag: string) => {
    const colors = [
      'bg-blue-500/10 text-blue-400 border-blue-500/20',
      'bg-purple-500/10 text-purple-400 border-purple-500/20',
      'bg-indigo-500/10 text-indigo-400 border-indigo-500/20',
      'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
      'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
      'bg-rose-500/10 text-rose-400 border-rose-500/20',
    ];
    let hash = 0;
    for (let i = 0; i < tag.length; i++) {
      hash = tag.charCodeAt(i) + ((hash << 5) - hash);
    }
    return colors[Math.abs(hash) % colors.length];
  };

  const getStatusDisplay = (status: TaskStatus) => {
    switch (status) {
      case TaskStatus.TODO: return 'Todo';
      case TaskStatus.IN_PROGRESS: return 'In Progress';
      case TaskStatus.DONE: return 'Done';
      default: return status;
    }
  };

  const getStatusBorderColor = (status: TaskStatus) => {
    switch (status) {
      case TaskStatus.TODO: return 'border-slate-700';
      case TaskStatus.IN_PROGRESS: return 'border-yellow-500/50';
      case TaskStatus.DONE: return 'border-green-500/50';
      default: return 'border-slate-700';
    }
  };

  const getCompletionPercentage = (status: TaskStatus) => {
    switch (status) {
      case TaskStatus.TODO: return 0;
      case TaskStatus.IN_PROGRESS: return 50;
      case TaskStatus.DONE: return 100;
      default: return 0;
    }
  };

  const getProgressColorClass = (status: TaskStatus) => {
    switch (status) {
      case TaskStatus.TODO: return 'bg-slate-700';
      case TaskStatus.IN_PROGRESS: return 'bg-indigo-500 shadow-[0_0_10px_rgba(99,102,241,0.3)]';
      case TaskStatus.DONE: return 'bg-emerald-500 shadow-[0_0_10px_rgba(16,185,129,0.3)]';
      default: return 'bg-slate-700';
    }
  };

  return (
    <div className="flex h-screen overflow-hidden bg-slate-950 text-slate-200">
      {/* Sidebar - Task List */}
      <aside className={`${isSidebarOpen ? 'w-80' : 'w-0'} flex-shrink-0 border-r border-slate-800 transition-all duration-300 overflow-hidden flex flex-col`}>
        <div className="p-4 border-b border-slate-800 flex items-center justify-between">
          <h1 className="text-xl font-bold text-indigo-400 flex items-center gap-2">
            <TerminalIcon />
            SpecFlow
          </h1>
          <div className="flex items-center gap-1">
            <button 
              onClick={undo}
              disabled={history.past.length === 0}
              className="p-1.5 text-slate-500 hover:text-white disabled:opacity-30 disabled:hover:text-slate-500 rounded transition-all"
              title="Undo (Ctrl+Z)"
            >
              <UndoIcon />
            </button>
            <button 
              onClick={redo}
              disabled={history.future.length === 0}
              className="p-1.5 text-slate-500 hover:text-white disabled:opacity-30 disabled:hover:text-slate-500 rounded transition-all"
              title="Redo (Ctrl+Y)"
            >
              <RedoIcon />
            </button>
            <button 
              onClick={() => {
                setGhTokenError(null);
                setIsShowingGhModal(true);
              }}
              className="p-1.5 text-slate-500 hover:text-indigo-400 hover:bg-slate-800 rounded transition-all ml-1"
              title="GitHub Integration Settings"
            >
              <GithubIcon size={16} />
            </button>
          </div>
        </div>

        <div className="p-4 flex-1 overflow-y-auto">
          <form onSubmit={addTask} className="space-y-3 mb-6">
            <input 
              type="text" 
              placeholder="Task Title (e.g. User Auth)"
              className="w-full bg-slate-900 border border-slate-700 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all"
              value={newTaskTitle}
              onChange={e => setNewTaskTitle(e.target.value)}
            />
            <textarea 
              placeholder="Details..."
              rows={2}
              className="w-full bg-slate-900 border border-slate-700 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500 resize-none transition-all"
              value={newTaskDesc}
              onChange={e => setNewTaskDesc(e.target.value)}
            />
            <input 
              type="text" 
              placeholder="Tags (comma separated)"
              className="w-full bg-slate-900 border border-slate-700 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all"
              value={newTaskTags}
              onChange={e => setNewTaskTags(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-2">
              <div className="flex items-center gap-2 bg-slate-900 border border-slate-700 rounded-md px-3 py-2 transition-all">
                <CalendarIcon size={14} />
                <input 
                  type="date" 
                  className="bg-transparent text-[11px] text-slate-300 focus:outline-none w-full [color-scheme:dark]"
                  value={newTaskDueDate}
                  onChange={e => setNewTaskDueDate(e.target.value)}
                />
              </div>
              <select 
                value={newTaskPriority}
                onChange={e => setNewTaskPriority(e.target.value as TaskPriority)}
                className="bg-slate-900 border border-slate-700 rounded-md px-3 py-2 text-[11px] text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all cursor-pointer"
              >
                <option value={TaskPriority.LOW}>Low Prio</option>
                <option value={TaskPriority.MEDIUM}>Mid Prio</option>
                <option value={TaskPriority.HIGH}>High Prio</option>
              </select>
            </div>
            <button 
              type="submit"
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white py-2 rounded-md text-sm font-medium transition-colors flex items-center justify-center gap-2 shadow-lg shadow-indigo-600/20"
            >
              <PlusIcon /> Add Task
            </button>
          </form>

          {/* Filter & Sort Controls */}
          <div className="mb-4 space-y-2 p-3 bg-slate-900/50 rounded-lg border border-slate-800">
            <div className="flex items-center justify-between text-[10px] text-slate-500 uppercase font-bold tracking-widest mb-1">
              <span className="flex items-center gap-1"><FilterIcon size={10} /> Filters</span>
              <span className="flex items-center gap-1"><SortIcon size={10} /> Sort</span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <select 
                value={statusFilter}
                onChange={e => setStatusFilter(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[10px] text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all cursor-pointer"
              >
                <option value="all">Status: All</option>
                <option value={TaskStatus.TODO}>Todo</option>
                <option value={TaskStatus.IN_PROGRESS}>Progress</option>
                <option value={TaskStatus.DONE}>Done</option>
              </select>
              <select 
                value={priorityFilter}
                onChange={e => setPriorityFilter(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[10px] text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all cursor-pointer"
              >
                <option value="all">Prio: All</option>
                <option value={TaskPriority.LOW}>Low</option>
                <option value={TaskPriority.MEDIUM}>Medium</option>
                <option value={TaskPriority.HIGH}>High</option>
              </select>
              <select 
                value={tagFilter}
                onChange={e => setTagFilter(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[10px] text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all cursor-pointer"
              >
                <option value="all">Tag: All</option>
                {allUniqueTags.map(tag => (
                  <option key={tag} value={tag}>#{tag}</option>
                ))}
              </select>
              <select 
                value={sortBy}
                onChange={e => setSortBy(e.target.value)}
                className="bg-slate-950 border border-slate-700 rounded px-1.5 py-1 text-[10px] text-slate-400 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all cursor-pointer"
              >
                <option value="newest">Newest</option>
                <option value="oldest">Oldest</option>
                <option value="due-soon">Due Soon</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <h2 className="text-xs font-semibold text-slate-500 uppercase tracking-widest mb-4 flex items-center justify-between">
              <span>Active Specs</span>
              <span className="text-[9px] bg-slate-800 px-1.5 rounded text-slate-400 font-normal">{filteredAndSortedTasks.length} results</span>
            </h2>
            {filteredAndSortedTasks.map(task => (
              <div 
                key={task.id}
                onClick={() => setSelectedTaskId(task.id)}
                className={`group cursor-pointer p-3 rounded-lg border transition-all ${
                  selectedTaskId === task.id 
                    ? 'bg-slate-800 border-indigo-500/50 ring-1 ring-indigo-500/20' 
                    : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                }`}
              >
                <div className="flex justify-between items-start">
                  <div className="flex-1 min-w-0">
                    <h3 className={`text-sm font-medium truncate ${selectedTaskId === task.id ? 'text-indigo-300' : 'text-slate-300'}`}>
                      {task.title}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-all">
                    {!task.spec && !task.isGenerating && (
                      <button 
                        onClick={(e) => { e.stopPropagation(); handleGenerateSpec(task); }}
                        className="p-1 text-slate-500 hover:text-indigo-400 transition-all"
                        title="Generate Spec"
                      >
                        <CodeIcon size={14} />
                      </button>
                    )}
                    {task.isGenerating && (
                      <div className="w-4 h-4 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin"></div>
                    )}
                    <button 
                      onClick={(e) => { e.stopPropagation(); removeTaskRequest(task.id); }}
                      className="p-1 text-slate-500 hover:text-red-400 transition-all"
                      title="Delete Task"
                    >
                      <TrashIcon />
                    </button>
                  </div>
                </div>
                {task.tags && task.tags.length > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1">
                    {task.tags.map(tag => (
                      <span key={tag} className={`text-[9px] px-1.5 py-0.5 rounded-full border ${getTagColor(tag)} font-medium`}>
                        {tag}
                      </span>
                    ))}
                  </div>
                )}
                <div className="mt-2 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`w-2 h-2 rounded-full ${
                      task.status === TaskStatus.DONE ? 'bg-green-500' : 
                      task.status === TaskStatus.IN_PROGRESS ? 'bg-yellow-500' : 'bg-slate-600'
                    }`}></span>
                    <span className="text-[10px] text-slate-500 uppercase font-medium">{getStatusDisplay(task.status)}</span>
                    <AlertTriangleIcon size={10} color={task.priority === TaskPriority.HIGH ? '#f87171' : task.priority === TaskPriority.MEDIUM ? '#fbbf24' : '#60a5fa'} />
                  </div>
                  {task.dueDate && (
                    <div className="flex items-center gap-1 text-[10px] text-slate-500">
                      <CalendarIcon size={10} />
                      {task.dueDate}
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 flex flex-col overflow-hidden relative">
        <header className="h-14 border-b border-slate-800 flex items-center justify-between px-6 bg-slate-900/50 backdrop-blur-sm sticky top-0 z-10">
          <div className="flex items-center gap-4">
            <button 
              onClick={() => setIsSidebarOpen(!isSidebarOpen)}
              className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-md transition-all"
            >
              <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="3" y1="12" x2="21" y2="12"></line><line x1="3" y1="6" x2="21" y2="6"></line><line x1="3" y1="18" x2="21" y2="18"></line></svg>
            </button>
            <div className="text-sm font-medium flex items-center gap-2">
              <span className="text-slate-500">Workspace /</span>
              <span className="text-slate-200">{selectedTask ? selectedTask.title : 'Overview'}</span>
            </div>
          </div>
          <div className="flex items-center gap-3">
             <div className="text-xs text-slate-500 flex items-center gap-2">
               <span className="inline-block w-1.5 h-1.5 rounded-full bg-green-500 animate-pulse"></span>
               System Online
             </div>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-8 max-w-5xl mx-auto w-full">
          {selectedTask ? (
            <div className="space-y-8 animate-in fade-in slide-in-from-bottom-2 duration-500">
              <section className={`p-6 rounded-xl border shadow-xl transition-all duration-500 ${isAnimatingDone ? 'bg-emerald-500/10 border-emerald-500/50 scale-[1.02] ring-4 ring-emerald-500/20' : 'bg-slate-900/40 border-slate-800 shadow-xl'}`}>
                <div className="flex justify-between items-start mb-4">
                  <div className="flex-1 mr-4">
                    {isEditing ? (
                      <div className="space-y-3">
                        <input 
                          type="text" 
                          className="w-full bg-slate-800 border border-indigo-500/50 rounded-md px-3 py-2 text-xl font-bold text-white focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all"
                          value={editTitle}
                          onChange={e => setEditTitle(e.target.value)}
                          placeholder="Task Title"
                          autoFocus
                        />
                        <textarea 
                          className="w-full bg-slate-800 border border-slate-700 rounded-md px-3 py-2 text-slate-300 leading-relaxed resize-none focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all"
                          value={editDesc}
                          onChange={e => setEditDesc(e.target.value)}
                          placeholder="Task Description"
                          rows={3}
                        />
                        <input 
                          type="text" 
                          className="w-full bg-slate-800 border border-slate-700 rounded-md px-3 py-2 text-sm text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all"
                          value={editTags}
                          onChange={e => setEditTags(e.target.value)}
                          placeholder="Tags (comma separated)"
                        />
                        <div className="flex flex-wrap items-center gap-4">
                          <div className="flex items-center gap-2 bg-slate-800 border border-slate-700 rounded-md px-3 py-1.5">
                            <CalendarIcon size={14} />
                            <input 
                              type="date" 
                              className="bg-transparent text-sm text-slate-300 focus:outline-none [color-scheme:dark]"
                              value={editDueDate}
                              onChange={e => setEditDueDate(e.target.value)}
                            />
                          </div>
                          <select 
                            value={editPriority}
                            onChange={e => setEditPriority(e.target.value as TaskPriority)}
                            className="bg-slate-800 border border-slate-700 rounded-md px-3 py-1.5 text-sm text-slate-300 focus:outline-none focus:ring-1 focus:ring-indigo-500 cursor-pointer"
                          >
                            <option value={TaskPriority.LOW}>Low Priority</option>
                            <option value={TaskPriority.MEDIUM}>Medium Priority</option>
                            <option value={TaskPriority.HIGH}>High Priority</option>
                          </select>
                          <div className="flex items-center gap-2 ml-auto">
                            <button 
                              onClick={saveEdit}
                              className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold py-1.5 px-4 rounded flex items-center gap-2 transition-all shadow-lg shadow-indigo-500/20"
                            >
                              <CheckIcon /> Save
                            </button>
                            <button 
                              onClick={cancelEditing}
                              className="bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold py-1.5 px-4 rounded flex items-center gap-2 transition-all"
                            >
                              <XIcon /> Cancel
                            </button>
                          </div>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex flex-col gap-2 mb-2">
                          <div className="flex items-center gap-2">
                            <div 
                              className="group relative cursor-pointer flex items-center gap-2"
                              onClick={() => startEditing(selectedTask)}
                            >
                              <h2 className="text-2xl font-bold text-white group-hover:text-indigo-400 transition-colors">
                                {selectedTask.title}
                              </h2>
                              <EditIcon size={16} className="text-slate-600 opacity-0 group-hover:opacity-100 transition-all" />
                            </div>
                            
                            {selectedTask.spec?.gistUrl && (
                              <a 
                                href={selectedTask.spec.gistUrl} 
                                target="_blank" 
                                rel="noopener noreferrer"
                                className="p-1.5 text-slate-500 hover:text-indigo-400 transition-all"
                                title="View on GitHub Gist"
                              >
                                <GithubIcon size={20} />
                              </a>
                            )}
                          </div>
                          
                          {/* Visual Progress Bar */}
                          <div className="w-full max-w-sm my-3 space-y-1.5">
                            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-500">
                              <span>Completion Percentage</span>
                              <span className={getCompletionPercentage(selectedTask.status) === 100 ? 'text-emerald-400' : 'text-slate-300'}>
                                {getCompletionPercentage(selectedTask.status)}%
                              </span>
                            </div>
                            <div className="h-1.5 w-full bg-slate-800/50 rounded-full overflow-hidden border border-slate-800/50">
                              <div 
                                className={`h-full transition-all duration-700 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${getProgressColorClass(selectedTask.status)}`}
                                style={{ width: `${getCompletionPercentage(selectedTask.status)}%` }}
                              ></div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3">
                            {selectedTask.dueDate && (
                              <span className="flex items-center gap-1.5 bg-slate-800/80 text-slate-400 px-2 py-1 rounded text-xs border border-slate-700">
                                <CalendarIcon size={12} />
                                Due: {selectedTask.dueDate}
                              </span>
                            )}
                            <span className={`flex items-center gap-1.5 bg-slate-800/80 ${getPriorityColor(selectedTask.priority)} px-2 py-1 rounded text-xs border border-slate-700`}>
                              <AlertTriangleIcon size={12} />
                              {selectedTask.priority.toUpperCase()}
                            </span>
                            {selectedTask.tags && selectedTask.tags.length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                {selectedTask.tags.map(tag => (
                                  <span key={tag} className={`text-xs px-2 py-0.5 rounded-full border ${getTagColor(tag)} font-medium`}>
                                    #{tag}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                        <div 
                          className="group relative cursor-pointer mt-4"
                          onClick={() => startEditing(selectedTask)}
                        >
                          <p className="text-slate-400 leading-relaxed max-w-2xl group-hover:bg-slate-800/30 rounded p-2 -ml-2 transition-all">
                            {selectedTask.description || 'No description provided. Click to add details.'}
                          </p>
                          <EditIcon size={14} className="absolute -top-2 -right-2 text-slate-600 opacity-0 group-hover:opacity-100 transition-all bg-slate-900 rounded-full p-0.5 border border-slate-700 shadow-xl" />
                        </div>
                      </>
                    )}
                  </div>
                  <div className="flex flex-col gap-3 min-w-[200px]">
                    <div className="flex flex-col gap-1.5">
                      <label className="text-[10px] text-slate-500 uppercase font-bold tracking-widest ml-1">Status</label>
                      <select
                        value={selectedTask.status}
                        onChange={(e) => updateTaskStatus(selectedTask.id, e.target.value as TaskStatus)}
                        className={`w-full bg-slate-900 border ${getStatusBorderColor(selectedTask.status)} text-slate-200 text-xs font-bold py-2 px-3 rounded-lg focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-all cursor-pointer shadow-lg hover:bg-slate-800`}
                      >
                        <option value={TaskStatus.TODO}>Todo (0%)</option>
                        <option value={TaskStatus.IN_PROGRESS}>In Progress (50%)</option>
                        <option value={TaskStatus.DONE}>Done (100%)</option>
                      </select>
                    </div>
                    
                    {!selectedTask.spec && !selectedTask.isGenerating && (
                      <button 
                        onClick={() => handleGenerateSpec(selectedTask)}
                        className="bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-bold py-2 px-3 rounded-lg flex items-center gap-2 transition-all shadow-lg shadow-indigo-500/20 w-full justify-center mt-1"
                      >
                        <CodeIcon /> Generate Spec
                      </button>
                    )}

                    {selectedTask.spec && !selectedTask.spec.gistUrl && (
                      <button 
                        onClick={() => handleCreateGist(selectedTask)}
                        disabled={isCreatingGist}
                        className={`bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-bold py-2 px-3 rounded-lg flex items-center gap-2 transition-all border border-slate-700 w-full justify-center mt-1 ${isCreatingGist ? 'opacity-50 cursor-not-allowed' : ''}`}
                      >
                        {isCreatingGist ? (
                          <div className="w-3 h-3 border-2 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin"></div>
                        ) : <GithubIcon size={14} />}
                        Share to Gist
                      </button>
                    )}
                  </div>
                </div>

                {selectedTask.isGenerating && (
                  <div className="py-12 flex flex-col items-center justify-center space-y-4">
                    <div className="w-12 h-12 border-4 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin"></div>
                    <p className="text-slate-400 text-sm animate-pulse">Gemini 3 is thinking and building specs...</p>
                  </div>
                )}
              </section>

              {selectedTask.spec && (
                <div className="space-y-12 pb-20">
                  <section>
                    <div className="flex items-center gap-2 mb-4">
                      <CodeIcon />
                      <h3 className="text-lg font-semibold text-white">Python Implementation</h3>
                    </div>
                    <CodeBlock code={selectedTask.spec.pythonCode} language="python" />
                  </section>

                  <section>
                    <div className="flex items-center gap-2 mb-4">
                      <TerminalIcon />
                      <h3 className="text-lg font-semibold text-white">Testing Suite</h3>
                    </div>
                    <CodeBlock code={selectedTask.spec.testCase} language="python" />
                  </section>

                  <section className="bg-slate-900/60 p-6 rounded-xl border border-slate-800">
                    <div className="flex items-center gap-2 mb-6">
                      <BookOpenIcon />
                      <h3 className="text-lg font-semibold text-white">OER Educational Resources</h3>
                    </div>
                    
                    {selectedTask.spec.oerError && selectedTask.spec.oerResources.length === 0 ? (
                      <div className="flex items-center gap-3 p-4 bg-slate-800/40 border border-yellow-500/20 rounded-lg text-sm text-yellow-200/80 italic">
                        <AlertTriangleIcon size={18} color="#eab308" />
                        {selectedTask.spec.oerError}
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {selectedTask.spec.oerResources.length > 0 ? (
                          selectedTask.spec.oerResources.map((res, i) => (
                            <a 
                              key={i} 
                              href={res.url} 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="p-4 bg-slate-800/50 hover:bg-slate-800 border border-slate-700/50 hover:border-indigo-500/30 rounded-lg transition-all group"
                            >
                              <h4 className="text-indigo-300 font-medium text-sm mb-1 group-hover:text-indigo-200 transition-colors flex items-center justify-between">
                                {res.title}
                                <svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="opacity-0 group-hover:opacity-100 transition-opacity"><line x1="7" y1="17" x2="17" y2="7"></line><polyline points="7 7 17 7 17 17"></polyline></svg>
                              </h4>
                              <p className="text-xs text-slate-500 line-clamp-2">{res.description}</p>
                              <span className="text-[10px] text-indigo-400/60 mt-2 block overflow-hidden text-ellipsis whitespace-nowrap">{res.url}</span>
                            </a>
                          ))
                        ) : (
                          <p className="text-slate-500 text-sm italic col-span-2">No specific educational resources found for this task.</p>
                        )}
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center space-y-6 text-center animate-in fade-in duration-700">
              <div className="w-24 h-24 bg-indigo-600/10 rounded-3xl flex items-center justify-center text-indigo-500 border border-indigo-500/20 shadow-2xl shadow-indigo-500/10 mb-2">
                <CodeIcon />
              </div>
              <div className="max-w-md">
                <h2 className="text-2xl font-bold text-white mb-3">Welcome to SpecFlow</h2>
                <p className="text-slate-500 leading-relaxed">
                  A specification-driven approach to task management. Add a task to get started, or select an existing one to generate code specifications and educational resources.
                </p>
              </div>
            </div>
          )}
        </div>
        
        {/* Persistent Call-to-Action / Status Bar */}
        <footer className="h-8 border-t border-slate-800 bg-slate-900 flex items-center justify-between px-4 text-[10px] text-slate-500 font-medium">
          <div className="flex items-center gap-4">
            <span className="flex items-center gap-1.5"><span className="w-2 h-2 rounded-full bg-blue-500"></span> Main Branch</span>
            <span className="flex items-center gap-1.5"><svg xmlns="http://www.w3.org/2000/svg" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="8" x2="12" y2="12"></line><line x1="12" y1="16" x2="12.01" y2="16"></line></svg> 0 Errors</span>
          </div>
          <div className="flex items-center gap-4">
            <span>UTF-8</span>
            <span className="text-indigo-400">Powered by Gemini 3 Flash</span>
          </div>
        </footer>
      </main>

      {/* GitHub Token Modal */}
      {isShowingGhModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-950/90 backdrop-blur-sm p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 text-indigo-400">
              <GithubIcon size={24} />
              <h3 className="text-lg font-bold text-white">GitHub Integration</h3>
            </div>
            <p className="text-slate-400 text-sm leading-relaxed">
              To share your generated specifications as Gists, please provide a GitHub Personal Access Token with the <code className="bg-slate-800 px-1 rounded text-indigo-300">gist</code> scope.
            </p>
            <div className="space-y-4">
              <div className="space-y-1">
                <input 
                  type="password" 
                  placeholder="ghp_xxxxxxxxxxxx"
                  className={`w-full bg-slate-950 border ${ghTokenError ? 'border-red-500' : 'border-slate-700'} rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-1 focus:ring-indigo-500 font-mono transition-all`}
                  defaultValue={githubToken}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      validateAndSaveGhToken((e.target as HTMLInputElement).value);
                    }
                  }}
                  onChange={() => setGhTokenError(null)}
                  id="ghTokenInput"
                />
                {ghTokenError && (
                  <p className="text-[10px] text-red-400 font-medium px-1 animate-in slide-in-from-top-1 duration-200">{ghTokenError}</p>
                )}
              </div>
              <div className="flex items-center gap-3">
                <button 
                  onClick={() => {
                    const val = (document.getElementById('ghTokenInput') as HTMLInputElement).value;
                    validateAndSaveGhToken(val);
                  }}
                  className="flex-1 bg-indigo-600 hover:bg-indigo-500 text-white font-bold py-2 rounded-md text-sm transition-all"
                >
                  Save Token
                </button>
                <button 
                  onClick={() => setIsShowingGhModal(false)}
                  className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-2 rounded-md text-sm transition-all"
                >
                  Cancel
                </button>
              </div>
            </div>
            <p className="text-[10px] text-slate-500 text-center">
              Your token is stored locally in your browser.
            </p>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {taskIdToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-sm p-4 animate-in fade-in duration-200">
          <div className="bg-slate-900 border border-slate-800 rounded-xl shadow-2xl max-w-sm w-full p-6 space-y-4 animate-in zoom-in-95 duration-200">
            <div className="flex items-center gap-3 text-red-400">
              <div className="p-2 bg-red-400/10 rounded-lg">
                <AlertTriangleIcon size={24} />
              </div>
              <h3 className="text-lg font-bold text-white">Delete Task?</h3>
            </div>
            <p className="text-slate-400 text-sm leading-relaxed">
              Are you sure you want to permanently delete <span className="text-slate-200 font-medium">"{taskToRemove?.title}"</span>? This action cannot be undone.
            </p>
            <div className="flex items-center gap-3 pt-2">
              <button 
                onClick={confirmRemoveTask}
                className="flex-1 bg-red-600 hover:bg-red-500 text-white font-bold py-2 rounded-md text-sm transition-all shadow-lg shadow-red-600/20"
              >
                Delete
              </button>
              <button 
                onClick={cancelRemoveTask}
                className="flex-1 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-2 rounded-md text-sm transition-all"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification */}
      {toast && (
        <div 
          className={`fixed bottom-12 right-6 z-[100] px-4 py-3 rounded-lg border shadow-2xl flex items-center gap-3 animate-in slide-in-from-right-full duration-300 transition-all ${
            toast.type === 'error' ? 'bg-red-950 border-red-500/50 text-red-200' : 
            toast.type === 'success' ? 'bg-indigo-900 border-indigo-500/50 text-indigo-100' :
            'bg-slate-900 border-slate-700 text-slate-200'
          }`}
        >
          {toast.type === 'error' ? (
            <AlertTriangleIcon size={18} color="#f87171" />
          ) : toast.type === 'success' ? (
            <CheckIcon />
          ) : (
            <TerminalIcon />
          )}
          <div className="flex flex-col">
            <span className="text-sm font-medium">{toast.message}</span>
            {toast.action && (
              <button 
                onClick={toast.action.onClick}
                className="text-xs text-indigo-400 font-bold hover:underline text-left mt-0.5"
              >
                {toast.action.label}
              </button>
            )}
          </div>
          <button 
            onClick={() => setToast(null)} 
            className="ml-2 p-1 hover:bg-white/10 rounded-md transition-colors text-slate-400 hover:text-white"
          >
            <XIcon size={14} />
          </button>
        </div>
      )}
    </div>
  );
};

export default App;
