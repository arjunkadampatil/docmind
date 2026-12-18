// Downloads the quantized all-MiniLM-L6-v2 (Apache-2.0) into public/models so the app serves it itself.
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

const MODEL = 'Xenova/all-MiniLM-L6-v2';
const REVISION = 'main';
const FILES = ['config.json', 'tokenizer.json', 'tokenizer_config.json', 'special_tokens_map.json', 'onnx/model_quantized.onnx'];
const out = join('public', 'models', MODEL);

for (const file of FILES) {
  const res = await fetch(`https://huggingface.co/${MODEL}/resolve/${REVISION}/${file}`);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  const target = join(out, file);
  await mkdir(dirname(target), { recursive: true });
  await writeFile(target, Buffer.from(await res.arrayBuffer()));
  console.log(file);
}
