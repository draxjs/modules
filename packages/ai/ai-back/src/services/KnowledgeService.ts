import fs from 'fs/promises';

class KnowledgeService {


    async getFromTxt(filePath: string): Promise<string> {
        const content = await fs.readFile(filePath, 'utf-8');
        return this.sanitizeText(content);
    }

    async getFromPdf(path: string, type: 'url'|'file' = 'url'): Promise<string> {
        // Optional peer dependencies are imported only when they are needed.
        const {getTextExtractor} = await import('office-text-extractor')
        const extractor = getTextExtractor()
        const text = await extractor.extractText({input: path, type: type});
        return this.sanitizeText(text);
    }

    async getFromUrl(url: string): Promise<string> {
        const response = await fetch(url);
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        const html = await response.text();
        const {JSDOM} = await import('jsdom')
        const dom = new JSDOM(html);
        dom.window.document.querySelectorAll('script, style, noscript, template').forEach(element => element.remove());
        const content = dom.window.document.body.textContent || '';
        return this.sanitizeText(content);
    }


      sanitizeText(text: string): string {
        // Limpieza ligera (solo espacios largos)
        return text.replace(/\s+/g, " ").trim();
    }


    chunkTextBySentence(text: string, chunkSize: number = 512): string[] {
        // The last alternative keeps a final sentence without closing punctuation.
        const sentences = (text.match(/[^.!?]*[.!?]+|[^.!?]+$/g) ?? []).filter(sentence => sentence.trim());
        const chunks: string[] = [];
        let currentChunk = '';

        for (const sentence of sentences) {
            const potentialChunk = currentChunk + ' ' + sentence;
            if (potentialChunk.length > chunkSize && currentChunk !== '') {
                chunks.push(currentChunk.trim());
                currentChunk = sentence;
            } else {
                currentChunk = potentialChunk;
            }
        }

        if (currentChunk) {
            chunks.push(currentChunk.trim());
        }

        return chunks;
    }
}

export default KnowledgeService;
export {KnowledgeService}
