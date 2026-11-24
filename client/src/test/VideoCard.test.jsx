import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import VideoCard from "../components/VideoCard";

const video = {
  _id: "64b7f1c2a1b2c3d4e5f60123",
  slug: "the-dark-horizon",
  title: "The Dark Horizon",
  genre: "Sci-Fi",
  releaseYear: 2025,
  duration: 5400,
  rating: 8.4,
  posterUrl: "/media/public/posters/dark-horizon.jpg",
  featured: true,
};

function renderCard(props = {}) {
  return render(
    <MemoryRouter>
      <VideoCard video={video} {...props} />
    </MemoryRouter>
  );
}

describe("VideoCard", () => {
  it("links to the details page and the player", () => {
    renderCard();

    expect(screen.getByRole("link", { name: /details/i })).toHaveAttribute(
      "href",
      "/title/the-dark-horizon"
    );
    expect(screen.getByRole("link", { name: /play the dark horizon/i })).toHaveAttribute(
      "href",
      "/watch/64b7f1c2a1b2c3d4e5f60123"
    );
  });

  it("shows metadata, rating and the featured badge", () => {
    renderCard();

    expect(screen.getByText("The Dark Horizon")).toBeInTheDocument();
    expect(screen.getByText("2025")).toBeInTheDocument();
    expect(screen.getByText("Sci-Fi")).toBeInTheDocument();
    expect(screen.getByText("8.4")).toBeInTheDocument();
    expect(screen.getByText("Featured")).toBeInTheDocument();
  });

  it("renders a progress bar only when progress is supplied", () => {
    const { rerender } = renderCard();
    expect(screen.queryByLabelText(/watched/i)).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <VideoCard video={video} progress={42} />
      </MemoryRouter>
    );
    expect(screen.getByLabelText("42% watched")).toBeInTheDocument();
  });

  it("falls back to an initial when no artwork exists", () => {
    renderCard({ video: { ...video, posterUrl: "", thumbnailUrl: "", backdropUrl: "" } });
    expect(screen.getByText("T")).toBeInTheDocument();
  });

  it("renders nothing without a video", () => {
    const { container } = render(
      <MemoryRouter>
        <VideoCard video={null} />
      </MemoryRouter>
    );
    expect(container).toBeEmptyDOMElement();
  });
});
