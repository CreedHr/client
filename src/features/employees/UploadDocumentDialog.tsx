import { useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Modal } from '@/components/ui/overlay';
import { Button } from '@/components/ui/button';
import { useToast } from '@/components/ui/toast';
import { errorMessage, http, HttpError } from '@/lib/http';
import { useModuleConfig } from '@/services/meta';
import { usePermissions } from '@/hooks/usePermissions';
import { FieldControl, initialValues, isVisible, validate, type FormState } from '@/features/modules/FieldControl';
import type { FieldDef } from '@/types';

interface BulkResult {
  uploaded: number;
  failed: number;
  results: { file: string; ok: boolean; message?: string }[];
}

/**
 * Upload one or more files into employee documents. One file → POST /employee-documents with the
 * form's details; several files → POST /employee-documents/bulk (without an employee, files named
 * EMPLOYEEID_Document type.pdf are matched to people and types).
 */
export function UploadDocumentDialog({ open, onClose, employeeUserId }: { open: boolean; onClose: () => void; employeeUserId?: string }) {
  const config = useModuleConfig('employeeDocuments');
  const { role } = usePermissions();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const selfOnly = role === 'Employee';
  const fields: FieldDef[] = config.fields.filter(
    (field) =>
      !field.tableOnly &&
      !config.readonlyKeys.includes(field.key) &&
      field.key !== 'status' &&
      !(field.key === 'employee' && (employeeUserId || selfOnly)) &&
      !(field.key === 'accessLevel' && selfOnly),
  );
  const [values, setValues] = useState<FormState>({});
  const [files, setFiles] = useState<File[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [report, setReport] = useState<BulkResult | null>(null);

  useEffect(() => {
    if (!open) return;
    setValues(initialValues(fields, null));
    setFiles([]);
    setErrors({});
    setReport(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const bulk = files.length > 1;
  // in bulk mode the employee comes from the file names unless chosen
  const required = (field: FieldDef) => field.required && !(bulk && field.key === 'employee');

  const submit = async () => {
    const found = validate(fields.map((field) => ({ ...field, required: required(field) })), values, false);
    if (!files.length) found.file = 'Choose a file.';
    setErrors(found);
    if (Object.keys(found).length) return;
    const form = new FormData();
    Object.entries(values).forEach(([key, value]) => {
      if (value.trim() !== '') form.append(key, value.trim());
    });
    if (employeeUserId) form.append('employee', employeeUserId);
    setSaving(true);
    try {
      if (bulk) {
        files.forEach((file) => form.append('files[]', file));
        const result = await http.upload<BulkResult>('/employee-documents/bulk', form);
        setReport(result);
        push(`${result.uploaded} uploaded${result.failed ? ` · ${result.failed} failed` : ''}`, result.failed ? 'error' : undefined);
      } else {
        form.append('file', files[0] as File);
        await http.upload('/employee-documents', form);
        push('Document uploaded');
        onClose();
      }
      void queryClient.invalidateQueries({ queryKey: ['records', 'employeeDocuments'] });
      void queryClient.invalidateQueries({ queryKey: ['document-summary'] });
    } catch (error) {
      if (error instanceof HttpError && error.errors) {
        const server: Record<string, string> = {};
        Object.entries(error.errors).forEach(([key, messages]) => {
          server[key] = messages[0] ?? 'Invalid';
        });
        setErrors(server);
      }
      push(errorMessage(error), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      title="Upload documents"
      subtitle="PDF, images, Word or Excel up to 10 MB each"
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            {report ? 'Close' : 'Cancel'}
          </Button>
          {report ? null : (
            <Button onClick={() => void submit()} disabled={saving}>
              {saving ? 'Uploading…' : bulk ? `Upload ${files.length} files` : 'Upload'}
            </Button>
          )}
        </>
      }
    >
      {report ? (
        <div className="tw">
          <table className="tbl">
            <thead>
              <tr>
                <th>File</th>
                <th>Result</th>
              </tr>
            </thead>
            <tbody>
              {report.results.map((row) => (
                <tr key={row.file}>
                  <td>{row.file}</td>
                  <td className={row.ok ? undefined : 'mut'}>{row.ok ? 'Uploaded' : row.message}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            void submit();
          }}
        >
          <div className="form-grid">
            <div className="field" style={{ gridColumn: '1 / -1' }}>
              <label htmlFor="document-files">Files *</label>
              <input
                id="document-files"
                ref={fileRef}
                type="file"
                multiple
                accept=".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx,.csv,.txt"
                onChange={(event) => setFiles(Array.from(event.target.files ?? []))}
              />
              {errors.file || errors.files ? <small className="err">{errors.file ?? errors.files}</small> : null}
              {bulk && !employeeUserId && !selfOnly ? (
                <small className="mut">
                  Several files: leave the employee empty to match files named EMPLOYEEID_Document type.pdf (for example EMP1-0004_PAN Card.pdf).
                </small>
              ) : null}
            </div>
            {fields
              .filter((field) => isVisible(field, values, false))
              .map((field) => (
                <FieldControl
                  key={field.key}
                  id={`upload-${field.key}`}
                  field={field}
                  value={values[field.key] ?? ''}
                  onChange={(value) => setValues((current) => ({ ...current, [field.key]: value }))}
                  error={errors[field.key]}
                  required={required(field)}
                  suggestions={config.suggestions[field.key]}
                  editing={false}
                />
              ))}
          </div>
        </form>
      )}
    </Modal>
  );
}
