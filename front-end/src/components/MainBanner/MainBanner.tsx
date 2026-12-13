import { useLayoutEffect, useRef } from 'react'
import feiraImage from '../../assets/main_banner_protal.jpg'
import { defaultBusinessDescription } from '../../utils/businessDescription'
import './MainBanner.css'

const MainBanner = () => {
    const bannerRef = useRef<HTMLDivElement>(null)

    useLayoutEffect(() => {
        const banner = bannerRef.current
        if (!banner) return

        const updateViewportFit = () => {
            // Chromium reports a wider layout viewport than the window when browser zoom is reduced.
            banner.toggleAttribute('data-viewport-fits-window', window.innerWidth <= window.outerWidth + 1)
        }

        updateViewportFit()
        window.addEventListener('resize', updateViewportFit)
        return () => window.removeEventListener('resize', updateViewportFit)
    }, [])

    return (
        <div id="inicio" className="MainBanner" ref={bannerRef}>
            <img src={feiraImage} alt="Imagem de uma feira de agricultores" />
            <h1>Direto do campo para a sua mesa</h1>
            <p>{defaultBusinessDescription}</p>
            <div className="MainBanner-buttons">
                <a className="home-page-action-button" href="/calendario">Ver Eventos</a>
                <a className="home-page-action-button" href="/produtores">Conhecer produtores</a>
            </div>
        </div>
    )
}

export default MainBanner
