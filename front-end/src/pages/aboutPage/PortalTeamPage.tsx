import { useState } from 'react'
import Header from '../../components/Header/Header'
import Footer from '../../components/Footer/Footer'
import Icon from '../../components/Icon'
import { revealOnScroll } from '../../utils/revealOnScroll'
import AboutPhotoFrame from './AboutPhotoFrame'
import { portalDevelopmentSteps, portalStoryPhoto, portalTeamMembers } from './aboutContent'
import './AboutPage.css'

function PortalTeamStory() {
    const [expanded, setExpanded] = useState(false)

    return (
        <section className="about-team-story" aria-labelledby="portal-team-story-title">
            <div className="about-team-story-copy" data-home-reveal-card>
                <header>
                    <span className="about-value-icon" ref={revealOnScroll}><Icon name="laptopCode" /></span>
                    <h2 id="portal-team-story-title">Como nasceu o portal</h2>
                </header>
                <p>O Portal Brotando Feiras nasceu no ambiente acadêmico, quando nós, estudantes, recebemos o desafio de desenvolver uma solução tecnológica que atendesse às necessidades da feira e contribuísse para a valorização da agricultura familiar em Tabuleiro do Norte, no Ceará.</p>
                <button
                    type="button"
                    className="disclosure-toggle about-team-story-toggle"
                    aria-controls="portal-team-story-rest"
                    aria-expanded={expanded}
                    onClick={() => setExpanded(open => !open)}
                >
                    {expanded ? 'Ler menos' : 'Ler mais'}
                </button>
                <div className="about-team-story-rest collapsible-panel" id="portal-team-story-rest">
                    <div className="collapsible-panel-clip">
                        <div className="about-team-story-paragraphs">
                            <p>Antes de escrever as primeiras linhas de código, buscamos compreender a história da feira, seus objetivos e a realidade das pessoas que fazem parte dela. A partir disso, transformamos os conhecimentos adquiridos durante nossa formação em uma solução digital acessível e alinhada às necessidades da comunidade.</p>
                            <p>Essa experiência nos permitiu ir além da sala de aula, vivenciando os desafios do desenvolvimento de software, do trabalho em equipe e da construção de uma solução com propósito social.</p>
                        </div>
                    </div>
                </div>
            </div>
            <AboutPhotoFrame photo={portalStoryPhoto} placeholderText="Foto da feira ou da equipe" className="about-team-story-photo" />
        </section>
    )
}

const PortalTeamPage = () => (
    <>
        <Header initialActiveLink="/sobre" />
        <main className="about-page about-team-page scroll-reveal-page" aria-labelledby="portal-team-title">
            <div className="about-shell about-team-body">
                <a href="/sobre" className="about-text-link"><Icon name="arrowLeft" /> Voltar para Sobre nós</a>
                <header className="about-team-intro" data-home-reveal-card>
                    <h1 id="portal-team-title" ref={revealOnScroll}>Quem fez o portal</h1>
                    <p>Conheça a história, o processo de desenvolvimento e a equipe por trás do Portal Brotando Feiras.</p>
                </header>
                <PortalTeamStory />

                <section className="about-team-process" aria-labelledby="portal-team-process-title">
                    <h2 id="portal-team-process-title" ref={revealOnScroll}>Nosso processo de desenvolvimento</h2>
                    <ol className="about-team-steps" role="list">
                        {portalDevelopmentSteps.map((step, index) => (
                            <li key={step.title} data-home-reveal-card>
                                <span className="about-value-icon" ref={revealOnScroll}><Icon name={step.icon} /></span>
                                <div>
                                    <h3>{index + 1}. {step.title}</h3>
                                    <p>{step.text}</p>
                                </div>
                                {index < portalDevelopmentSteps.length - 1 && <Icon name="chevronRight" className="about-team-step-arrow" />}
                            </li>
                        ))}
                    </ol>
                </section>
            </div>

            <section className="about-shell about-team-credits" aria-labelledby="portal-team-credits-title">
                <header data-home-reveal-card>
                    <h2 id="portal-team-credits-title" ref={revealOnScroll}>Nossa equipe</h2>
                    <p>Somos estudantes do IFCE, Campus Tabuleiro do Norte, e desenvolvemos o Portal Brotando Feiras em parceria com o Instituto Brotar.</p>
                </header>
                <ul className="about-team-members" role="list">
                    {portalTeamMembers.map(({ name, photo, position }) => (
                        <li className="about-team-member" key={name} data-home-reveal-card>
                            <div className="about-team-portrait" ref={revealOnScroll}>
                                {photo ? (
                                    <img src={photo} alt="" style={{ objectPosition: position }} loading="lazy" decoding="async" />
                                ) : (
                                    <span className="about-value-icon"><Icon name="user" /></span>
                                )}
                            </div>
                            <h3>{name}</h3>
                        </li>
                    ))}
                </ul>
            </section>
        </main>
        <Footer />
    </>
)

export default PortalTeamPage
