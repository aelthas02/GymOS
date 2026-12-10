import type { INestApplicationContext } from '@nestjs/common';
import { RepositorioDeExercicios } from '../modules/treinos/application/portas';
import type { PADROES_DE_MOVIMENTO } from '../modules/treinos/domain/alternativas';
import type { GRUPOS_MUSCULARES } from '../modules/treinos/domain/ficha';

interface ExercicioDaBiblioteca {
  nome: string;
  grupoMuscular: (typeof GRUPOS_MUSCULARES)[number];
  equipamento: string;
  padrao: (typeof PADROES_DE_MOVIMENTO)[number];
  /** Id do vídeo no YouTube. */
  video?: string;
  /** As que o professor escolheu; as sugeridas por semelhança vêm depois no app. */
  alternativas?: readonly string[];
}

/**
 * Biblioteca com padrão de movimento e alternativas para todos os exercícios das fichas de exemplo
 * (Ritmo, Forja e demo), mais os substitutos para quando a máquina estiver ocupada.
 */
export const BIBLIOTECA_DO_SEED: readonly ExercicioDaBiblioteca[] = [
  // Peito
  {
    nome: 'Supino reto',
    grupoMuscular: 'Peito',
    equipamento: 'Barra',
    padrao: 'Empurrar horizontal',
    video: 'rT7DgCr-3pg',
    alternativas: ['Supino com halteres', 'Flexão de braço', 'Crucifixo na máquina', 'Chest press'],
  },
  {
    nome: 'Supino inclinado',
    grupoMuscular: 'Peito',
    equipamento: 'Barra',
    padrao: 'Empurrar horizontal',
    video: 'rT7DgCr-3pg',
    alternativas: ['Supino inclinado com halteres', 'Chest press', 'Flexão de braço'],
  },
  {
    nome: 'Crucifixo',
    grupoMuscular: 'Peito',
    equipamento: 'Halteres',
    padrao: 'Empurrar horizontal',
    alternativas: ['Crucifixo na máquina', 'Crossover', 'Supino com halteres'],
  },
  {
    nome: 'Supino com halteres',
    grupoMuscular: 'Peito',
    equipamento: 'Halteres',
    padrao: 'Empurrar horizontal',
  },
  {
    nome: 'Supino inclinado com halteres',
    grupoMuscular: 'Peito',
    equipamento: 'Halteres',
    padrao: 'Empurrar horizontal',
  },
  {
    nome: 'Flexão de braço',
    grupoMuscular: 'Peito',
    equipamento: 'Peso do corpo',
    padrao: 'Empurrar horizontal',
  },
  {
    nome: 'Crucifixo na máquina',
    grupoMuscular: 'Peito',
    equipamento: 'Máquina',
    padrao: 'Empurrar horizontal',
  },
  {
    nome: 'Chest press',
    grupoMuscular: 'Peito',
    equipamento: 'Máquina',
    padrao: 'Empurrar horizontal',
  },
  {
    nome: 'Crossover',
    grupoMuscular: 'Peito',
    equipamento: 'Polia',
    padrao: 'Empurrar horizontal',
  },
  // Costas
  {
    nome: 'Puxada frontal',
    grupoMuscular: 'Costas',
    equipamento: 'Polia',
    padrao: 'Puxar vertical',
    video: 'CAwf7n6Luuc',
    alternativas: ['Barra fixa', 'Pulldown na máquina', 'Puxada com triângulo'],
  },
  {
    nome: 'Remada curvada',
    grupoMuscular: 'Costas',
    equipamento: 'Barra',
    padrao: 'Puxar horizontal',
    video: 'FWJR5Ve8bnQ',
    alternativas: ['Remada com halter', 'Remada na máquina', 'Remada baixa'],
  },
  {
    nome: 'Remada baixa',
    grupoMuscular: 'Costas',
    equipamento: 'Polia',
    padrao: 'Puxar horizontal',
    video: 'FWJR5Ve8bnQ',
    alternativas: ['Remada na máquina', 'Remada com halter', 'Remada curvada'],
  },
  {
    nome: 'Barra fixa',
    grupoMuscular: 'Costas',
    equipamento: 'Peso do corpo',
    padrao: 'Puxar vertical',
  },
  {
    nome: 'Pulldown na máquina',
    grupoMuscular: 'Costas',
    equipamento: 'Máquina',
    padrao: 'Puxar vertical',
  },
  {
    nome: 'Puxada com triângulo',
    grupoMuscular: 'Costas',
    equipamento: 'Polia',
    padrao: 'Puxar vertical',
  },
  {
    nome: 'Remada com halter',
    grupoMuscular: 'Costas',
    equipamento: 'Halteres',
    padrao: 'Puxar horizontal',
  },
  {
    nome: 'Remada na máquina',
    grupoMuscular: 'Costas',
    equipamento: 'Máquina',
    padrao: 'Puxar horizontal',
  },
  // Pernas
  {
    nome: 'Agachamento livre',
    grupoMuscular: 'Pernas',
    equipamento: 'Barra',
    padrao: 'Agachar',
    video: 'bEv6CCg2BC8',
    alternativas: ['Agachamento no Smith', 'Hack machine', 'Agachamento goblet', 'Leg press'],
  },
  {
    nome: 'Leg press',
    grupoMuscular: 'Pernas',
    equipamento: 'Máquina',
    padrao: 'Agachar',
    video: 'IZxyjW7MPJQ',
    alternativas: ['Hack machine', 'Agachamento goblet', 'Agachamento no Smith'],
  },
  {
    nome: 'Afundo',
    grupoMuscular: 'Pernas',
    equipamento: 'Peso do corpo',
    padrao: 'Agachar',
    alternativas: ['Agachamento búlgaro', 'Agachamento goblet'],
  },
  {
    nome: 'Mesa flexora',
    grupoMuscular: 'Pernas',
    equipamento: 'Máquina',
    padrao: 'Flexão de joelho',
    video: 'IZxyjW7MPJQ',
    alternativas: ['Cadeira flexora', 'Flexora com caneleira', 'Stiff com halteres'],
  },
  {
    nome: 'Stiff',
    grupoMuscular: 'Pernas',
    equipamento: 'Barra',
    padrao: 'Dobrar o quadril',
    alternativas: ['Stiff com halteres', 'Elevação pélvica', 'Mesa flexora'],
  },
  {
    nome: 'Panturrilha em pé',
    grupoMuscular: 'Pernas',
    equipamento: 'Máquina',
    padrao: 'Panturrilha',
    alternativas: ['Panturrilha sentado', 'Panturrilha no leg press', 'Panturrilha com halter'],
  },
  {
    nome: 'Agachamento no Smith',
    grupoMuscular: 'Pernas',
    equipamento: 'Smith',
    padrao: 'Agachar',
  },
  { nome: 'Hack machine', grupoMuscular: 'Pernas', equipamento: 'Máquina', padrao: 'Agachar' },
  {
    nome: 'Agachamento goblet',
    grupoMuscular: 'Pernas',
    equipamento: 'Halteres',
    padrao: 'Agachar',
  },
  {
    nome: 'Agachamento búlgaro',
    grupoMuscular: 'Pernas',
    equipamento: 'Halteres',
    padrao: 'Agachar',
  },
  {
    nome: 'Cadeira flexora',
    grupoMuscular: 'Pernas',
    equipamento: 'Máquina',
    padrao: 'Flexão de joelho',
  },
  {
    nome: 'Flexora com caneleira',
    grupoMuscular: 'Pernas',
    equipamento: 'Caneleira',
    padrao: 'Flexão de joelho',
  },
  {
    nome: 'Stiff com halteres',
    grupoMuscular: 'Pernas',
    equipamento: 'Halteres',
    padrao: 'Dobrar o quadril',
  },
  {
    nome: 'Elevação pélvica',
    grupoMuscular: 'Pernas',
    equipamento: 'Barra',
    padrao: 'Dobrar o quadril',
  },
  {
    nome: 'Panturrilha sentado',
    grupoMuscular: 'Pernas',
    equipamento: 'Máquina',
    padrao: 'Panturrilha',
  },
  {
    nome: 'Panturrilha no leg press',
    grupoMuscular: 'Pernas',
    equipamento: 'Leg press',
    padrao: 'Panturrilha',
  },
  {
    nome: 'Panturrilha com halter',
    grupoMuscular: 'Pernas',
    equipamento: 'Halteres',
    padrao: 'Panturrilha',
  },
  // Ombros
  {
    nome: 'Desenvolvimento',
    grupoMuscular: 'Ombros',
    equipamento: 'Halteres',
    padrao: 'Empurrar vertical',
    video: 'qEwKCR5JCog',
    alternativas: ['Desenvolvimento na máquina', 'Desenvolvimento com barra'],
  },
  {
    nome: 'Elevação lateral',
    grupoMuscular: 'Ombros',
    equipamento: 'Halteres',
    padrao: 'Elevação de ombro',
    alternativas: ['Elevação lateral na polia', 'Elevação lateral na máquina'],
  },
  {
    nome: 'Desenvolvimento na máquina',
    grupoMuscular: 'Ombros',
    equipamento: 'Máquina',
    padrao: 'Empurrar vertical',
  },
  {
    nome: 'Desenvolvimento com barra',
    grupoMuscular: 'Ombros',
    equipamento: 'Barra',
    padrao: 'Empurrar vertical',
  },
  {
    nome: 'Elevação lateral na polia',
    grupoMuscular: 'Ombros',
    equipamento: 'Polia',
    padrao: 'Elevação de ombro',
  },
  {
    nome: 'Elevação lateral na máquina',
    grupoMuscular: 'Ombros',
    equipamento: 'Máquina',
    padrao: 'Elevação de ombro',
  },
  // Braços
  {
    nome: 'Rosca direta',
    grupoMuscular: 'Braços',
    equipamento: 'Barra W',
    padrao: 'Flexão de cotovelo',
    video: 'kwG2ipFRgfo',
    alternativas: ['Rosca com halteres', 'Rosca na polia', 'Rosca Scott na máquina'],
  },
  {
    nome: 'Rosca martelo',
    grupoMuscular: 'Braços',
    equipamento: 'Halteres',
    padrao: 'Flexão de cotovelo',
    alternativas: ['Rosca na polia', 'Rosca direta'],
  },
  {
    nome: 'Tríceps testa',
    grupoMuscular: 'Braços',
    equipamento: 'Barra W',
    padrao: 'Extensão de cotovelo',
    video: 'kwG2ipFRgfo',
    alternativas: ['Tríceps francês', 'Tríceps corda', 'Tríceps no banco'],
  },
  {
    nome: 'Tríceps corda',
    grupoMuscular: 'Braços',
    equipamento: 'Polia',
    padrao: 'Extensão de cotovelo',
    video: 'kwG2ipFRgfo',
    alternativas: ['Tríceps na polia com barra', 'Tríceps francês', 'Tríceps no banco'],
  },
  {
    nome: 'Mergulho',
    grupoMuscular: 'Braços',
    equipamento: 'Peso do corpo',
    padrao: 'Extensão de cotovelo',
    alternativas: ['Tríceps no banco', 'Mergulho na máquina', 'Supino fechado'],
  },
  {
    nome: 'Rosca com halteres',
    grupoMuscular: 'Braços',
    equipamento: 'Halteres',
    padrao: 'Flexão de cotovelo',
  },
  {
    nome: 'Rosca na polia',
    grupoMuscular: 'Braços',
    equipamento: 'Polia',
    padrao: 'Flexão de cotovelo',
  },
  {
    nome: 'Rosca Scott na máquina',
    grupoMuscular: 'Braços',
    equipamento: 'Máquina',
    padrao: 'Flexão de cotovelo',
  },
  {
    nome: 'Tríceps francês',
    grupoMuscular: 'Braços',
    equipamento: 'Halteres',
    padrao: 'Extensão de cotovelo',
  },
  {
    nome: 'Tríceps na polia com barra',
    grupoMuscular: 'Braços',
    equipamento: 'Polia',
    padrao: 'Extensão de cotovelo',
  },
  {
    nome: 'Tríceps no banco',
    grupoMuscular: 'Braços',
    equipamento: 'Peso do corpo',
    padrao: 'Extensão de cotovelo',
  },
  {
    nome: 'Mergulho na máquina',
    grupoMuscular: 'Braços',
    equipamento: 'Máquina',
    padrao: 'Extensão de cotovelo',
  },
  {
    nome: 'Supino fechado',
    grupoMuscular: 'Braços',
    equipamento: 'Barra',
    padrao: 'Extensão de cotovelo',
  },
  // Abdômen
  {
    nome: 'Prancha',
    grupoMuscular: 'Abdômen',
    equipamento: 'Peso do corpo',
    padrao: 'Core',
    video: 'ASdvN_XEl_c',
    alternativas: ['Prancha lateral', 'Abdominal na máquina', 'Roda abdominal'],
  },
  {
    nome: 'Prancha lateral',
    grupoMuscular: 'Abdômen',
    equipamento: 'Peso do corpo',
    padrao: 'Core',
  },
  {
    nome: 'Abdominal na máquina',
    grupoMuscular: 'Abdômen',
    equipamento: 'Máquina',
    padrao: 'Core',
  },
  { nome: 'Roda abdominal', grupoMuscular: 'Abdômen', equipamento: 'Roda', padrao: 'Core' },
];

/**
 * Cria o que falta da biblioteca no tenant do contexto e completa padrão e alternativas de quem
 * ainda não os tem (bancos semeados antes deles). O que a academia já editou fica como está.
 */
export async function semearBiblioteca(app: Pick<INestApplicationContext, 'get'>): Promise<void> {
  const exercicios = app.get(RepositorioDeExercicios);
  for (const item of BIBLIOTECA_DO_SEED) {
    const dados = {
      nome: item.nome,
      grupoMuscular: item.grupoMuscular,
      equipamento: item.equipamento,
      videoUrl: item.video ? `https://youtu.be/${item.video}` : null,
      instrucoes: null,
      padrao: item.padrao,
      alternativas: [...(item.alternativas ?? [])],
    };
    const atual = await exercicios.porNome(item.nome);
    if (!atual) {
      await exercicios.criar(dados);
    } else if (atual.padrao === null && atual.alternativas.length === 0) {
      const { id, ...campos } = atual;
      await exercicios.atualizar(id, {
        ...campos,
        padrao: dados.padrao,
        alternativas: dados.alternativas,
      });
    }
  }
}
