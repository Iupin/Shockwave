import { createLimiter, processLimiter } from './limiter'

// The DOM typings do not cover the scope an audio worklet runs in.
declare const sampleRate: number
declare class AudioWorkletProcessor {}
declare function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void

class LimiterProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors(): object[] {
    return [{ name: 'active', defaultValue: 0, minValue: 0, maxValue: 1, automationRate: 'k-rate' }]
  }

  private readonly limiter = createLimiter(sampleRate, 2)

  process(inputs: Float32Array[][], outputs: Float32Array[][], parameters: Record<string, Float32Array>): boolean {
    processLimiter(this.limiter, inputs[0], outputs[0], parameters.active[0] > 0)
    return true
  }
}

registerProcessor('limiter', LimiterProcessor)
