export const TIPO_VEHICULO_DEFAULTS: {
  code: string;
  name: string;
  axleConfigurations: {
    designacion: string;
    numeroEjes: number;
    pesoMaximoKg: number;
    toleranciaPositivaPct: number;
  }[];
}[] = [
  {
    code: 'CAMION_SENCILLO',
    name: 'Camión sencillo',
    axleConfigurations: [
      {
        designacion: 'C2',
        numeroEjes: 2,
        pesoMaximoKg: 17000,
        toleranciaPositivaPct: 3,
      },
    ],
  },
  {
    code: 'DOBLETROQUE',
    name: 'Doble troque',
    axleConfigurations: [
      {
        designacion: 'C3',
        numeroEjes: 3,
        pesoMaximoKg: 28000,
        toleranciaPositivaPct: 3,
      },
    ],
  },
  {
    code: 'TRACTOCAMION',
    name: 'Tractocamión',
    axleConfigurations: [
      {
        designacion: '3S2',
        numeroEjes: 5,
        pesoMaximoKg: 48000,
        toleranciaPositivaPct: 3,
      },
      {
        designacion: '3S3',
        numeroEjes: 6,
        pesoMaximoKg: 52000,
        toleranciaPositivaPct: 3,
      },
    ],
  },
];
