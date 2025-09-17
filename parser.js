export function extractNeededInfo(text) {
    // \d+ — любое количество цифр, [:.] — разделитель, \d+ — цифры после разделителя
    const match = text.match(
        /Планируется времени на неделю:\s*\d+[:.]\d+,\s*итого времени за неделю:\s*\d+[:.]\d+/
    );
    return match ? match[0].trim() : '';
}
