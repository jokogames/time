Rails.application.routes.draw do
  root to: redirect("/time", status: 302)

  scope "/time" do
    get "/", to: "pages#home", as: :home
    PagesController::TOOLS.each { |tool| get tool, to: "pages##{tool}", as: tool }

    # The server's clock, for the clocks page to measure how far off the visitor's is.
    get "now", to: "now#show"

    # What a signed-in visitor keeps: their browser's copy and the server's exchange their changes.
    post "sync", to: "sync#create"

    # Sign-in with the Joko Games account (OpenID Connect, jokogames.com).
    post "login", to: "sessions#new"
    get "auth/callback", to: "sessions#create", as: :auth_callback
    delete "login", to: "sessions#destroy", as: :logout
    delete "data", to: "sessions#erase", as: :erase

    get "up", to: "rails/health#show", as: :rails_health_check
  end
end
