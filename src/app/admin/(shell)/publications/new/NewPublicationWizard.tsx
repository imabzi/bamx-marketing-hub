'use client';

import { ArrowLeft, ArrowRight, Check, Monitor, Send, Smartphone, Tablet } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import styles from '@/app/admin/admin.module.css';
import { PdfUploadField } from '@/components/publications/PdfUploadField';
import { PublicationForm, toPayload, validatePublicationForm, type FormErrors, type PublicationFormValues } from '@/components/publications/PublicationForm';
import { Button } from '@/components/ui/Button';
import { Segmented } from '@/components/ui/SearchInput';
import { Card } from '@/components/ui/Surface';
import { useToast } from '@/components/ui/Toast';
import { apiRequest, ClientApiError, type UploadedPdf } from '@/lib/clientApi';
import wizard from './wizard.module.css';

interface Props {
  collections: { id: string; name: string }[];
  maxBytes: number;
  publicBaseUrl: string;
  canPublish: boolean;
  defaults: { language: string; allowDownload: boolean; listed: boolean };
}

type Step = 'upload' | 'details' | 'processing' | 'preview';
const STEPS: { id: Step; label: string }[] = [
  { id: 'upload', label: 'Upload PDF' },
  { id: 'details', label: 'Details' },
  { id: 'processing', label: 'Processing' },
  { id: 'preview', label: 'Preview & publish' },
];

const DEVICES = {
  desktop: { label: 'Desktop', width: '100%', height: 640 },
  tablet: { label: 'Tablet', width: '820px', height: 640 },
  mobile: { label: 'Mobile', width: '390px', height: 720 },
} as const;
type Device = keyof typeof DEVICES;

export function NewPublicationWizard({ collections, maxBytes, publicBaseUrl, canPublish, defaults }: Props) {
  const router = useRouter();
  const toast = useToast();
  const [step, setStep] = useState<Step>('upload');
  const [upload, setUpload] = useState<UploadedPdf | null>(null);
  const [uploading, setUploading] = useState(false);
  const [values, setValues] = useState<PublicationFormValues>({
    title: '', subtitle: '', issue: '', collectionId: '', publicationDate: '', description: '', slug: '',
    language: defaults.language, allowDownload: defaults.allowDownload, listed: defaults.listed,
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [processing, setProcessing] = useState<{ state: 'running' | 'error'; message: string } | null>(null);
  const [created, setCreated] = useState<{ id: string; slug: string } | null>(null);
  const [device, setDevice] = useState<Device>('desktop');
  const [publishing, setPublishing] = useState(false);

  // Warn before leaving mid-way (the staged upload would be discarded after 24 h).
  useEffect(() => {
    if (step === 'preview' || (!upload && !uploading)) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [step, upload, uploading]);

  useEffect(() => {
    document.getElementById('wizard-step-title')?.focus();
  }, [step]);

  const createPublication = async () => {
    if (!upload) return;
    setStep('processing');
    setProcessing({ state: 'running', message: 'Creating the publication and storing the PDF as version 1…' });
    try {
      const result = await apiRequest<{ publication: { id: string; slug: string } }>('/api/publications', {
        json: { ...toPayload(values), uploadId: upload.id, publish: false },
      });
      setCreated(result.publication);
      setProcessing(null);
      setStep('preview');
    } catch (error) {
      const apiError = error as ClientApiError;
      if (apiError.code === 'slug_taken' || apiError.field === 'slug') {
        setErrors({ slug: apiError.message });
        setProcessing(null);
        setStep('details');
        return;
      }
      if (apiError.code === 'upload_missing') {
        setUpload(null);
        setProcessing(null);
        setStep('upload');
        toast.error(apiError.message);
        return;
      }
      setProcessing({ state: 'error', message: apiError.message });
    }
  };

  const goToProcessing = () => {
    const found = validatePublicationForm(values);
    setErrors(found);
    if (Object.keys(found).length === 0) void createPublication();
  };

  const publish = async () => {
    if (!created) return;
    setPublishing(true);
    try {
      await apiRequest(`/api/publications/${created.id}/status`, { json: { action: 'publish' } });
      toast.success('Publication published');
      router.push(`/admin/publications/${created.id}`);
    } catch (error) {
      toast.error((error as Error).message);
      setPublishing(false);
    }
  };

  const stepIndex = STEPS.findIndex((s) => s.id === step);

  return (
    <>
      <header className={styles.pageHeader}>
        <div>
          <span className={styles.eyebrow}>New publication</span>
          <h1 className={styles.pageTitle} id="wizard-step-title" tabIndex={-1}>{STEPS[stepIndex].label}</h1>
        </div>
      </header>

      <ol className={wizard.steps} aria-label="Progress">
        {STEPS.map((item, index) => (
          <li key={item.id} className={index < stepIndex ? wizard.done : index === stepIndex ? wizard.current : undefined} aria-current={index === stepIndex ? 'step' : undefined}>
            <span className={wizard.stepNumber}>{index < stepIndex ? <Check aria-hidden="true" /> : index + 1}</span>
            <span className={wizard.stepLabel}>{item.label}</span>
          </li>
        ))}
      </ol>

      {step === 'upload' && (
        <Card padded>
          <PdfUploadField maxBytes={maxBytes} uploaded={upload} onUploaded={setUpload} onBusyChange={setUploading} />
          <div className={wizard.footer}>
            <Button variant="ghost" onClick={() => router.push('/admin/publications')} disabled={uploading}>Cancel</Button>
            <Button variant="primary" icon={<ArrowRight />} disabled={!upload || uploading} onClick={() => setStep('details')}>Continue</Button>
          </div>
        </Card>
      )}

      {step === 'details' && (
        <Card padded>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              goToProcessing();
            }}
            noValidate
          >
            <PublicationForm values={values} onChange={setValues} errors={errors} collections={collections} publicBaseUrl={publicBaseUrl} autoSlug />
            <div className={wizard.footer}>
              <Button variant="ghost" icon={<ArrowLeft />} onClick={() => setStep('upload')}>Back</Button>
              <Button type="submit" variant="primary" icon={<ArrowRight />}>Create & preview</Button>
            </div>
          </form>
        </Card>
      )}

      {step === 'processing' && processing && (
        <Card padded>
          <div className={wizard.processing} role="status" aria-live="polite">
            {processing.state === 'running' ? <span className={wizard.spinner} aria-hidden="true" /> : null}
            <p className={processing.state === 'error' ? wizard.processingError : undefined}>{processing.message}</p>
            {processing.state === 'error' && (
              <div className={styles.row}>
                <Button icon={<ArrowLeft />} onClick={() => { setProcessing(null); setStep('details'); }}>Back to details</Button>
                <Button variant="primary" onClick={() => void createPublication()}>Try again</Button>
              </div>
            )}
          </div>
        </Card>
      )}

      {step === 'preview' && created && (
        <>
          <div className={wizard.previewBar}>
            <p className={styles.muted}>
              Saved as a private <strong>draft</strong>. Check the cover, page order and flipping on each device, then publish.
            </p>
            <Segmented
              label="Preview device"
              value={device}
              onChange={setDevice}
              options={[
                { value: 'desktop', label: 'Desktop', icon: <Monitor /> },
                { value: 'tablet', label: 'Tablet', icon: <Tablet /> },
                { value: 'mobile', label: 'Mobile', icon: <Smartphone /> },
              ]}
            />
          </div>
          <div className={wizard.previewStage}>
            <iframe
              key={device}
              title={`Preview on ${DEVICES[device].label}`}
              src={`/admin/publications/${created.id}/preview?embed=1`}
              className={wizard.previewFrame}
              style={{ width: DEVICES[device].width, height: DEVICES[device].height }}
            />
          </div>
          <div className={wizard.footer}>
            <Button onClick={() => { toast.success('Saved as draft'); router.push(`/admin/publications/${created.id}`); }} disabled={publishing}>
              Save as draft
            </Button>
            {canPublish && (
              <Button variant="primary" icon={<Send />} loading={publishing} onClick={publish}>Publish</Button>
            )}
          </div>
        </>
      )}
    </>
  );
}
