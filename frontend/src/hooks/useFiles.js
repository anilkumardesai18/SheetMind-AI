import { useEffect } from "react";
import { useApp } from "../context/AppContext";

export function useFiles() {
  const { files, chats, dbConnected, loadingFiles, refreshFiles, uploadFile, deleteFile } = useApp();

  useEffect(() => {
    refreshFiles();
  }, [refreshFiles]);

  return {
    files,
    chats,
    dbConnected,
    loading: loadingFiles,
    refetch: refreshFiles,
    uploadFile,
    deleteFile,
  };
}

