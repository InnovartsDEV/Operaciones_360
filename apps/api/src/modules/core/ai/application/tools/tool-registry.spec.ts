import type { AiTool, AiToolCollection } from '../../domain/models/chat.types';
import { AI_TOOL_POSITION, AiToolRegistrar } from './ai-tool-registrar';
import { ToolRegistry } from './tool-registry';

jest.mock('./company-tools', () => ({ CompanyTools: class {} }));
jest.mock('./zone-tools', () => ({ ZoneTools: class {} }));
jest.mock('./scale-tools', () => ({ ScaleTools: class {} }));
jest.mock('./vehicle-tools', () => ({ VehicleTools: class {} }));
jest.mock('./fixed-route-tools', () => ({ FixedRouteTools: class {} }));
jest.mock('./client-tools', () => ({ ClientTools: class {} }));
jest.mock('./tariff-tools', () => ({ TariffTools: class {} }));
jest.mock('./waste-request-tools', () => ({ WasteRequestTools: class {} }));

function collection(...names: string[]): AiToolCollection {
  const tools: AiTool[] = names.map((name) => ({
    name,
    description: name,
    parameters: null,
    execute: () => Promise.resolve(name),
  }));
  return { all: () => tools };
}

type Built = ConstructorParameters<typeof ToolRegistry>;

function build(registrar: AiToolRegistrar) {
  const args = [
    registrar,
    collection('empresa'),
    collection('zona'),
    collection('bascula'),
    collection('vehiculo'),
    collection('ruta'),
    collection('cliente'),
    collection('tarifa'),
    collection('solicitud'),
  ] as unknown as Built;
  return new ToolRegistry(...args);
}

describe('ToolRegistry', () => {
  it('keeps the original order when other modules register their tools later', () => {
    const registrar = new AiToolRegistrar();
    const registry = build(registrar);
    registrar.register(AI_TOOL_POSITION.treatment, collection('tratamiento'));
    registrar.register(AI_TOOL_POSITION.disposalSite, collection('celda'));
    expect(registry.all().map((tool) => tool.name)).toEqual([
      'empresa',
      'zona',
      'bascula',
      'celda',
      'vehiculo',
      'ruta',
      'cliente',
      'tarifa',
      'tratamiento',
      'solicitud',
    ]);
  });

  it('runs a registered tool and answers an unknown one', async () => {
    const registrar = new AiToolRegistrar();
    const registry = build(registrar);
    registrar.register(AI_TOOL_POSITION.treatment, collection('tratamiento'));
    const ctx = {} as Parameters<ToolRegistry['execute']>[2];
    await expect(registry.execute('tratamiento', {}, ctx)).resolves.toBe(
      'tratamiento',
    );
    await expect(registry.execute('otra', {}, ctx)).resolves.toEqual({
      error: 'Herramienta desconocida: otra',
    });
  });

  it('rejects two tools with the same name', () => {
    const registrar = new AiToolRegistrar();
    const registry = build(registrar);
    registrar.register(AI_TOOL_POSITION.treatment, collection('empresa'));
    expect(() => registry.all()).toThrow(
      'Herramienta de IA duplicada: empresa',
    );
  });
});
