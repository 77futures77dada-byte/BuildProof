declare module 'meshoptimizer/meshopt_decoder_reference.js' {
  export const MeshoptDecoder: {
    decodeGltfBuffer(output: Uint8Array, count: number, stride: number, input: Uint8Array, mode: string): void
  }
}
