import { describe, it, expect } from 'vitest'
import { DemoTranscriptor } from '../src/adapters/stt/transcriptores.js'

/**
 * El modo demo usa el texto que el navegador ya transcribió. Antes, cuando no
 * llegaba texto, devolvía una frase de relleno marcada como demo: esa frase
 * acababa en el archivo familiar como si la persona la hubiera contado.
 */
describe('transcriptor de demostración', () => {
  it('usa el texto que transcribió el navegador', async () => {
    const resultado = await new DemoTranscriptor().transcribir({
      audio: null,
      textoAlternativo: '  Mi mamá cosía en el patio.  ',
      mime: null
    })
    expect(resultado).toEqual({
      texto: 'Mi mamá cosía en el patio.',
      confianza: 1,
      origen: 'demo'
    })
  })

  it('no inventa texto cuando solo llegó audio', async () => {
    await expect(
      new DemoTranscriptor().transcribir({
        audio: Buffer.from('RIFF-AUDIO-SIN-TEXTO'),
        textoAlternativo: null,
        mime: 'audio/webm'
      })
    ).rejects.toMatchObject({ codigo: 'stt_sin_texto' })
  })

  it('distingue el caso en que no llegó ni audio ni texto', async () => {
    await expect(
      new DemoTranscriptor().transcribir({
        audio: null,
        textoAlternativo: null,
        mime: null
      })
    ).rejects.toMatchObject({ codigo: 'stt_sin_audio' })
  })
})
