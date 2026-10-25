FROM vllm/vllm-openai:latest

ENV MODEL_ID=Qwen/Qwen3-8B
ENV HOST=0.0.0.0
ENV PORT=8000
ENV MAX_MODEL_LEN=8192

EXPOSE 8000

CMD ["bash", "-lc", "if [ -z \"$XEDRION_MODEL_API_KEY\" ]; then echo 'XEDRION_MODEL_API_KEY must be set; refusing to start an unprotected model API.' >&2; exit 1; fi; exec vllm serve \"$MODEL_ID\" --host \"$HOST\" --port \"$PORT\" --max-model-len \"$MAX_MODEL_LEN\" --api-key \"$XEDRION_MODEL_API_KEY\""]
