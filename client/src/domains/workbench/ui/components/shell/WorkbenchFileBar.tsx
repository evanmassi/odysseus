import { useRef, useState, type RefObject } from 'react';

import { Brain, ChevronDown, Download, FilePlus, FolderOpen, Save, Upload } from 'lucide-react';

import { Button, DropdownMenu, MenuDivider, MenuItem, Tooltip } from '@shared/ui';

import {
  ProtocolFileService,
  type ProtocolFileHandle,
} from '../../../services/ProtocolFileService';

interface WorkbenchFileBarProps {
  recentFiles: readonly ProtocolFileHandle[];
  onNew: () => void;
  onOpenPicker: () => void;
  onOpenRecent: (handle: ProtocolFileHandle) => void;
  onOpenUpload: (file: File) => void;
  onSave: (asNewFile: boolean) => void;
  onSaveLabMemory: () => void;
  onLoadLabMemory: (file: File) => void;
}

function JsonFilePicker({
  inputRef,
  onPick,
}: {
  inputRef: RefObject<HTMLInputElement>;
  onPick: (file: File) => void;
}) {
  return (
    <input
      ref={inputRef}
      type="file"
      accept=".json,application/json"
      hidden
      onChange={event => {
        const [file] = event.currentTarget.files ?? [];
        event.currentTarget.value = '';
        if (file) onPick(file);
      }}
    />
  );
}

export function WorkbenchFileBar({
  recentFiles,
  onNew,
  onOpenPicker,
  onOpenRecent,
  onOpenUpload,
  onSave,
  onSaveLabMemory,
  onLoadLabMemory,
}: WorkbenchFileBarProps) {
  const [isOpenMenuShown, setIsOpenMenuShown] = useState(false);
  const [isMemoryMenuShown, setIsMemoryMenuShown] = useState(false);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const memoryButtonRef = useRef<HTMLButtonElement>(null);
  const uploadRef = useRef<HTMLInputElement>(null);
  const memoryUploadRef = useRef<HTMLInputElement>(null);

  const openMenuChoice = (act: () => void) => {
    setIsOpenMenuShown(false);
    act();
  };

  const memoryMenuChoice = (act: () => void) => {
    setIsMemoryMenuShown(false);
    act();
  };

  const handleOpenClick = () => {
    if (ProtocolFileService.canSaveInPlace) setIsOpenMenuShown(shown => !shown);
    else uploadRef.current?.click();
  };

  return (
    <div className="flex flex-none items-center">
      <span className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="sm"
          leftIcon={<FilePlus className="h-4 w-4" />}
          onClick={onNew}
        >
          New
        </Button>
        <Button
          ref={openButtonRef}
          variant="ghost"
          size="sm"
          leftIcon={<FolderOpen className="h-4 w-4" />}
          rightIcon={
            ProtocolFileService.canSaveInPlace ? <ChevronDown className="h-3.5 w-3.5" /> : undefined
          }
          onClick={handleOpenClick}
        >
          Open
        </Button>
        <Tooltip content="Ctrl+S · Ctrl+Shift+S to save as">
          <Button
            variant="ghost"
            size="sm"
            leftIcon={<Save className="h-4 w-4" />}
            onClick={() => onSave(false)}
          >
            Save
          </Button>
        </Tooltip>
        <Button
          ref={memoryButtonRef}
          variant="ghost"
          size="sm"
          leftIcon={<Brain className="h-4 w-4" />}
          rightIcon={<ChevronDown className="h-3.5 w-3.5" />}
          onClick={() => setIsMemoryMenuShown(shown => !shown)}
        >
          Lab memory
        </Button>
      </span>
      <DropdownMenu
        isOpen={isOpenMenuShown}
        onClose={() => setIsOpenMenuShown(false)}
        triggerRef={openButtonRef}
        align="end"
      >
        <MenuItem
          icon={FolderOpen}
          label="Open a file…"
          shortcut="Ctrl+O"
          onClick={() => openMenuChoice(onOpenPicker)}
        />
        {recentFiles.length > 0 && <MenuDivider />}
        {recentFiles.map(handle => (
          <MenuItem
            key={handle.name}
            label={handle.name}
            onClick={() => openMenuChoice(() => onOpenRecent(handle))}
          />
        ))}
      </DropdownMenu>
      <DropdownMenu
        isOpen={isMemoryMenuShown}
        onClose={() => setIsMemoryMenuShown(false)}
        triggerRef={memoryButtonRef}
        align="end"
      >
        <MenuItem
          icon={Download}
          label="Save lab memory to a file"
          onClick={() => memoryMenuChoice(onSaveLabMemory)}
        />
        <MenuItem
          icon={Upload}
          label="Load lab memory from a file…"
          onClick={() => memoryMenuChoice(() => memoryUploadRef.current?.click())}
        />
      </DropdownMenu>
      <JsonFilePicker inputRef={uploadRef} onPick={onOpenUpload} />
      <JsonFilePicker inputRef={memoryUploadRef} onPick={onLoadLabMemory} />
    </div>
  );
}
