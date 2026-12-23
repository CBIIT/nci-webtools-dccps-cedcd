import { useEffect, useRef, useState } from "react";
import { useDispatch } from "react-redux";
import { withBasename } from "../../basename";
import { setHasUnsavedChanges } from "../../reducers/unsavedChangesReducer";

// File content is uploaded before the document references are saved with the
// section. Do not let an in-flight upload finish in a different questionnaire.
export default function useAttachmentUpload(cohortId, updateMessage) {
  const dispatch = useDispatch();
  const [loading, setLoading] = useState(null);
  const pending = useRef(null);

  useEffect(() => {
    setLoading(null);
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [cohortId]);

  async function upload(fileList, category, onUploaded) {
    if (!fileList?.length || pending.current) return;
    const files = Array.from(fileList);
    const warn = (content) => updateMessage({ show: true, type: "warning", content });
    if (category === 5 && !/\.pdf$/i.test(files[0].name)) return warn("Please upload a PDF file.");
    if (files.some((file) => /["\r\n]/.test(file.name))) return warn("Please rename the file and try again.");
    const controller = new AbortController();
    pending.current = controller;
    setLoading(category);
    updateMessage({ show: false });
    try {
      const body = new FormData();
      for (const file of files) body.append("cohortFile", file, file.name);
      const response = await fetch(withBasename(`/api/questionnaire/upload/${cohortId}/${category}`), {
        method: "POST",
        signal: controller.signal,
        body,
      });
      if (controller.signal.aborted) return;
      if (response.status === 409) return warn("A file with this name already exists. Rename the file and try again.");
      if (response.status === 400)
        return warn("Check the file type, size and name. Use at most 100 characters for the name.");
      if (!response.ok || (await response.json())?.status !== 200) throw new Error("Upload failed");
      if (controller.signal.aborted) return;
      onUploaded(
        files.map(({ name }) => ({
          fileId: 0,
          fileCategory: category,
          filename: name,
          status: 1,
        })),
      );
      dispatch(setHasUnsavedChanges(true));
    } catch {
      if (!controller.signal.aborted) warn("The upload failed. Please try again.");
    } finally {
      if (pending.current === controller) {
        pending.current = null;
        setLoading(null);
      }
    }
  }

  return { upload, loading, uploading: loading !== null };
}
