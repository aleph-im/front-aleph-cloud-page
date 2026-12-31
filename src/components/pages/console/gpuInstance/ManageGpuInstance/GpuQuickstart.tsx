import {
  Button,
  NoisyContainer,
  useCopyToClipboardAndNotify,
} from '@aleph-front/core'
import ExternalLink from '@/components/common/ExternalLink'
import { gpuQuickstartCommand, gpuServiceCommand } from '@/domain/gpuQuickstart'

export default function GpuQuickstart() {
  const copyCommand = useCopyToClipboardAndNotify(gpuQuickstartCommand)

  const copyService = useCopyToClipboardAndNotify(gpuServiceCommand)

  return (
    <NoisyContainer>
      <details>
        <summary tw="cursor-pointer">Run an AI model with Ollama</summary>
        <div tw="flex flex-col items-start gap-3 mt-3">
          <p>
            Connect over SSH first. The VM needs Docker, NVIDIA drivers and the{' '}
            <ExternalLink
              href="https://docs.ollama.com/docker"
              text="NVIDIA Container Toolkit"
              underline
            />
            . Choose one command below and run it in the VM.
          </p>
          <p>
            Each option downloads the Ollama image and{' '}
            <ExternalLink
              href="https://ollama.com/library/qwen2.5:0.5b"
              text="Qwen 2.5 (398 MB)"
              underline
            />
            . It runs one prompt without publishing a port. Check PROCESSOR in
            the output to see whether the model used the GPU.
          </p>
          <strong>One prompt</strong>
          <pre tw="w-full whitespace-pre-wrap break-all">
            <code>{gpuQuickstartCommand}</code>
          </pre>
          <Button
            type="button"
            size="md"
            variant="secondary"
            onClick={copyCommand}
          >
            Copy inference command
          </Button>
          <p className="tp-body2">
            Press Ctrl+C to interrupt. The demo times out after five minutes
            inside the container.
          </p>
          <details tw="w-full">
            <summary tw="cursor-pointer">
              Keep the model service running after SSH disconnects
            </summary>
            <div tw="flex flex-col items-start gap-3 mt-3">
              <p>
                This starts a background container named{' '}
                <code>aleph-ollama</code>. If that name is taken, Docker leaves
                the existing container alone.
              </p>
              <pre tw="w-full whitespace-pre-wrap break-all">
                <code>{gpuServiceCommand}</code>
              </pre>
              <Button
                type="button"
                size="md"
                variant="secondary"
                onClick={copyService}
              >
                Copy service command
              </Button>
              <p>
                Replace ID with the container ID returned on success. Check the
                first answer and processor, then open a chat or stop the
                service.
              </p>
              <pre tw="w-full whitespace-pre-wrap break-all">
                <code>{`docker logs ID
docker exec -it ID ollama run qwen2.5:0.5b
docker stop ID`}</code>
              </pre>
            </div>
          </details>
          <p className="tp-body2">
            Docker removes the container and model on exit. The image stays
            cached and the VM keeps running. Normal VM charges continue.
          </p>
        </div>
      </details>
    </NoisyContainer>
  )
}
