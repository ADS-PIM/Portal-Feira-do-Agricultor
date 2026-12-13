import communityPhoto from '../../assets/about/musica-na-feira.jpeg'
import historyPhoto from '../../assets/about/faixa-brotando-feiras.jpeg'
import womenPhoto from '../../assets/about/mulheres-na-feira.jpeg'
import fairSquarePhoto from '../../assets/about/feira-na-praca.jpeg'
import adrianPhoto from '../../assets/about/adrian-oliveira-de-lima.jpeg'
import alerrandroPhoto from '../../assets/about/alerrandro-lima-maia.jpeg'
import heitorPhoto from '../../assets/about/heitor-chaves-freire.jpeg'
import mayaraPhoto from '../../assets/about/mayara-maia-ferreira.webp'
import type { IconName } from '../../components/Icon'

export type AboutPhoto = { src: string | null; alt: string; position?: string }
export const aboutPhotos: Record<'community' | 'history' | 'women', AboutPhoto> = {
    community: { src: communityPhoto, alt: 'Sanfoneiro toca sob a tenda azul da feira, ao lado de um cartaz do Instituto Brotar.', position: '50% 55%' },
    history: { src: historyPhoto, alt: 'Faixa do Brotando Feiras e do Instituto Brotar pendurada em uma das tendas da feira.' },
    women: { src: womenPhoto, alt: 'Feirantes atendem uma visitante em uma banca com frutas e outros alimentos.', position: '50% 20%' },
}

// Based on the supplied Caminhada (Oct/2026), pp. 3–5, and Estatuto, pp. 1–2.
// The sources differ on the starting year; the narrative does not fix that date.
export const aboutJourney = [
    {
        title: 'Tudo começa com as famílias',
        text: 'A feira nasceu das ações do projeto Comunidades Vivas, com o apoio do Instituto Brotar. Famílias se reuniram para mostrar e vender o que produziam no semiárido.',
    },
    {
        title: 'Uma pausa e um novo começo',
        text: 'O fim do projeto e a pandemia interromperam as vendas. Com novas parcerias e a chegada de outras famílias, o grupo retomou os encontros.',
    },
    {
        title: 'Um nome, muitas histórias',
        text: 'Em 2024, a feira ganhou o nome Brotando Feira. Na Praça da Matriz, a caminhada continua, aproximando o campo e a cidade.',
    },
]

export const aboutValues: { icon: IconName; title: string; text: string; color: string }[] = [
    { icon: 'seedling', title: 'Cuidado com a terra', color: 'green', text: 'Valorizamos a agroecologia: um jeito de produzir que cuida da terra e busca reduzir o uso de agrotóxicos.' },
    { icon: 'store', title: 'Trabalho valorizado', color: 'orange', text: 'A venda direta e o preço justo ajudam a renda a ficar com quem produz e movimentam a economia da comunidade.' },
    { icon: 'users', title: 'Decisões em conjunto', color: 'pink', text: 'A feira é organizada pelo grupo. Reuniões e formações ajudam a cuidar desse espaço e de quem faz parte dele.' },
    { icon: 'comments', title: 'Saberes que se encontram', color: 'green', text: 'Receitas, plantas, artesanato e conversas valorizam nossa cultura e aproximam as gerações.' },
]

export const portalStoryPhoto: AboutPhoto = {
    src: fairSquarePhoto,
    alt: 'Feirantes e visitantes sob tendas azuis enfeitadas com bandeirinhas coloridas na praça.',
    position: '45% 50%',
}

export const portalDevelopmentSteps: { icon: IconName; title: string; text: string }[] = [
    { icon: 'clipboard', title: 'Levantamento', text: 'Compreensão da história da feira e das necessidades de quem utilizaria o portal.' },
    { icon: 'layers', title: 'Planejamento', text: 'Definição dos requisitos, das funcionalidades e das tecnologias.' },
    { icon: 'pen', title: 'Prototipação', text: 'Criação das telas e da experiência de navegação do portal.' },
    { icon: 'code', title: 'Desenvolvimento', text: 'Construção da interface, do servidor e integração das funcionalidades.' },
    { icon: 'circleCheck', title: 'Testes e ajustes', text: 'Validação das funcionalidades, correções e melhorias de usabilidade.' },
    { icon: 'rocket', title: 'Entrega', text: 'Disponibilização do portal para a comunidade e continuidade do projeto.' },
]

export const portalTeamMembers: { name: string; photo: string | null; position?: string }[] = [
    { name: 'Alerrandro Lima Maia', photo: alerrandroPhoto, position: '50% 4%' },
    { name: 'Heitor Chaves Freire', photo: heitorPhoto, position: '50% 36%' },
    { name: 'Adrian Oliveira de Lima', photo: adrianPhoto, position: '50% 7%' },
    { name: 'Mayara Maia Ferreira', photo: mayaraPhoto, position: '50% 39%' },
]
